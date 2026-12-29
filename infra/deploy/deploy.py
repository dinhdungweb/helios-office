#!/usr/bin/env python3
"""CORE-31: main-only, locally verified deployments. No GitHub/VPS credentials in CI."""
import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request

SHA = re.compile(r"[0-9a-f]{40}\Z")
RELEASE = re.compile(r"(?:baseline-)?[0-9a-f]{40}\Z")
ENV_FILES = [Path(prefix) / name for prefix in (".", "apps/api", "apps/web")
             for name in (".env", ".env.local", ".env.production", ".env.production.local")]


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def atomic_json(path, data):
    temporary = path.with_suffix(".tmp")
    with temporary.open("w") as handle:
        os.chmod(temporary, 0o600)
        json.dump(data, handle, indent=2)
        handle.flush()
        os.fsync(handle.fileno())
    temporary.replace(path)


def safe_child(root, relative):
    relative = Path(relative)
    if relative.is_absolute() or ".." in relative.parts:
        raise RuntimeError("Unsafe release path")
    target = root / relative
    for ancestor in [target, *target.parents]:
        if ancestor == root:
            break
        if ancestor.is_symlink():
            raise RuntimeError("Symlink in protected release path: " + str(relative))
    if not target.resolve().is_relative_to(root.resolve()):
        raise RuntimeError("Release path escaped its directory")
    return target


def validate_links(release):
    for parent, dirs, files in os.walk(release, followlinks=False):
        for name in dirs + files:
            path = Path(parent) / name
            if path.is_symlink() and not path.resolve().is_relative_to(release.resolve()):
                raise RuntimeError("External build symlink: " + str(path.relative_to(release)))


def additive_sql(sql, existing_tables):
    """Fail closed for contraction/backfills; permit backward-compatible expansion.

    This is a compatibility guard for reviewed main code, not a sandbox for hostile SQL.
    Non-expanding migrations must be performed separately before automatic deployment.
    """
    token = re.compile(r"--[^\n]*|/\*.*?\*/|'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|[A-Za-z_][\w$]*|[^\s]", re.S)
    statements, current = [], []
    for match in token.finditer(sql):
        value = match.group()
        if value.startswith(("--", "/*")):
            continue
        if value == ";":
            if current:
                statements.append(current)
            current = []
        else:
            current.append(value)
    if current:
        statements.append(current)
    created = set()
    for parts in statements:
        words = [p.upper() if not p.startswith(('"', "'")) else p for p in parts]
        if words[:2] == ["CREATE", "TABLE"]:
            if len(parts) < 4 or parts[3] != "(" or parts[2].strip('"') in existing_tables:
                raise RuntimeError("Only new CREATE TABLE statements are automatic")
            if any(w in {"DROP", "TRUNCATE", "SELECT", "PROGRAM"} for w in words):
                raise RuntimeError("Unsupported CREATE TABLE expression")
            created.add(parts[2].strip('"'))
        elif words[:3] == ["CREATE", "UNIQUE", "INDEX"]:
            # Safe only on a table created by this same migration: there are no existing rows
            # or old-app writes for a new uniqueness constraint to reject.
            if len(parts) < 7 or words[4] != "ON" or parts[5].strip('"') not in created:
                raise RuntimeError("Unique indexes on existing tables require a controlled change")
            if any(w in {"DROP", "TRUNCATE", "SELECT", "PROGRAM"} for w in words):
                raise RuntimeError("Unsupported unique index expression")
        elif words[:2] == ["CREATE", "INDEX"]:
            if any(w in {"DROP", "TRUNCATE", "PROGRAM"} for w in words):
                raise RuntimeError("Unsupported index expression")
        elif words[:2] == ["ALTER", "TABLE"] and len(parts) == 9 and words[3:5] == ["ALTER", "COLUMN"] and words[6:] == ["DROP", "NOT", "NULL"]:
            # Relaxing a NOT NULL only widens what the column accepts; the previous app keeps writing values.
            pass
        elif words[:2] == ["ALTER", "TABLE"]:
            if len(words) < 5 or words[3] != "ADD":
                raise RuntimeError("Only ADD migrations are automatic")
            if any(w in {"DROP", "TRUNCATE", "RENAME", "ALTER", "PROGRAM"} for w in words[2:]):
                raise RuntimeError("Destructive or unsupported ALTER migration")
            if parts[2].strip('"') not in created:
                if words[4] != "COLUMN" or any(w in {"CONSTRAINT", "CHECK", "REFERENCES", "UNIQUE", "GENERATED"} for w in words):
                    raise RuntimeError("Constraints on existing tables require a separate migration")
                # Split ADD clauses only; do not mistake DECIMAL(10,2) for another column.
                starts = [i for i in range(len(words)-1) if words[i:i+2] == ["ADD", "COLUMN"]]
                for index, start in enumerate(starts):
                    clause = words[start:starts[index+1] if index+1 < len(starts) else len(words)]
                    required = any(clause[i:i+2] == ["NOT", "NULL"] for i in range(len(clause)-1))
                    if required and "DEFAULT" not in clause:
                        raise RuntimeError("New required columns need a default for the previous app")
        else:
            raise RuntimeError("Migration needs a controlled database change: " + " ".join(words[:3]))
    return created


class Standby:
    """Keep the incumbent web and API reachable while Compose replaces the primary."""
    services = {"api": (14001, 4000), "web": (13001, 3000)}
    label = "vn.sunrockgroup.office.standby=core31"
    host = "office.sunrockgroup.vn"

    def __init__(self, deploy):
        self.deploy = deploy
        self.flag = deploy.root / ".serve-standby"

    def containers(self):
        result = self.deploy.command(["docker", "ps", "-aq", "--filter", "label=" + self.label],
                                     capture=True, timeout=15)
        return result.split()

    def start(self, pending):
        release = Path(pending["previous_release"])
        if self.flag.exists() or self.containers() or self.deploy.source.resolve() != release:
            raise RuntimeError("Unexpected standby or primary state before deployment")
        self.verify_route(False)
        for service, (port, target) in self.services.items():
            # Compose one-offs inherit runtime settings but do not claim the primary DNS aliases.
            name = "hoff-standby-" + service
            self.deploy.compose("run", "-d", "-T", "--no-deps", "--pull", "never",
                                "--name", name, "--label", self.label,
                                "-v", f"{release}:/workspace", "-p", f"127.0.0.1:{port}:{target}",
                                service, timeout=60)
            self.deploy.command(["docker", "update", "--restart=unless-stopped", name], timeout=15)
        self.ready(pending["previous_sha"])

    def ready(self, sha):
        for service in self.services:
            revision = self.deploy.command(["docker", "exec", "hoff-standby-" + service,
                                            "cat", "/workspace/.helios-revision"], capture=True, timeout=10)
            if revision != sha:
                raise RuntimeError("Standby revision mismatch")
        consecutive = 0
        for _ in range(45):
            try:
                status, body = self.deploy.request("http://127.0.0.1:14001/api/v1/health")
                good = (status == 200 and json.loads(body)["status"] == "ok"
                        and self.deploy.request("http://127.0.0.1:13001/login")[0] == 200
                        and self.deploy.request("http://127.0.0.1:14001/api/v1/employees")[0] == 401)
                consecutive = consecutive + 1 if good else 0
                if consecutive >= 3:
                    return
            except (OSError, ValueError, KeyError, TypeError):
                consecutive = 0
            time.sleep(1)
        raise RuntimeError("Standby login, API or authorization check failed")

    def verify_route(self, standby):
        # Exercise the live TLS virtual host. A missing or stale include must fail closed.
        marker = "13001:14001" if standby else "13000:14000"
        for path, required in (("/.hoff-deploy-route", marker), ("/login", "200"),
                               ("/api/v1/health", "200"), ("/api/v1/employees", "401")):
            output = [] if path == "/.hoff-deploy-route" else ["-o", "/dev/null", "-w", "%{http_code}"]
            value = self.deploy.command(["curl", "-fsS" if not output else "-sS", "--noproxy", "*",
                                         "--max-time", "6", "--resolve", self.host + ":443:127.0.0.1",
                                         *output, "https://" + self.host + path], capture=True, timeout=10)
            if value != required:
                raise RuntimeError("Unexpected production routing or status at " + path)

    def drain(self, standby):
        ports = (13001, 14001) if standby else (13000, 14000)
        quiet = 0
        for _ in range(120):
            connections = self.deploy.command(["ss", "-Hnt", "state", "established",
                                               f"( dport = :{ports[0]} or dport = :{ports[1]} )"],
                                              capture=True, timeout=10)
            quiet = 0 if connections else quiet + 1
            if quiet >= 3:
                return
            time.sleep(1)
        raise RuntimeError("HTTP or socket connections still active, retaining serving containers")

    def route(self, standby):
        if standby:
            self.flag.touch(mode=0o600)
        else:
            self.flag.unlink(missing_ok=True)
        self.verify_route(standby)
        print("TRAFFIC", "standby" if standby else "primary", flush=True)

    def cleanup(self):
        if self.flag.exists():
            raise RuntimeError("Refusing to remove a serving standby")
        ids = self.containers()
        if ids:
            self.verify_route(False)
            self.drain(True)
            self.deploy.command(["docker", "rm", "-f", *ids], timeout=45)


class Deployment:
    def __init__(self, root, retry=False):
        self.root = Path(root).resolve()
        self.control = self.root / "deploy"
        self.releases = self.root / "releases"
        self.config = json.loads((self.control / "config.json").read_text())
        self.state_path = self.control / "state.json"
        self.state = json.loads(self.state_path.read_text())
        self.repository = self.control / "repository.git"
        self.source = self.root / "source"
        self.retry = retry

    def command(self, args, capture=False, stdout=None, input=None, timeout=1800):
        environment = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_CONFIG_GLOBAL="/dev/null")
        result = subprocess.run([str(a) for a in args], cwd=self.root, env=environment,
                                input=input, stdout=subprocess.PIPE if capture else stdout,
                                check=True, timeout=timeout)
        return result.stdout.decode().strip() if capture else ""

    def compose(self, *args, **kwargs):
        return self.command(["docker", "compose", "--project-directory", self.root,
                             "--env-file", self.root / "infra.env", "-f", self.root / "compose.yaml", *args], **kwargs)

    def git(self, *args, **kwargs):
        return self.command(["git", "--git-dir", self.repository, *args], **kwargs)

    def save(self, **changes):
        self.state.update(changes)
        self.state["updated_at"] = now()
        atomic_json(self.state_path, self.state)

    def latest(self):
        value = self.command(["git", "ls-remote", "--exit-code", self.config["repository"], "refs/heads/main"], capture=True, timeout=60).split()[0]
        if not SHA.fullmatch(value):
            raise RuntimeError("Invalid main revision")
        return value

    def create_release(self, sha):
        target = self.releases / sha
        if target.exists():
            self.remove_release(target)
        target.mkdir(mode=0o755)
        process = subprocess.Popen(["git", "--git-dir", str(self.repository), "archive", "--format=tar", sha], stdout=subprocess.PIPE)
        try:
            with tarfile.open(fileobj=process.stdout, mode="r|") as archive:
                for member in archive:
                    if not (member.isdir() or member.isfile()):
                        raise RuntimeError("Source archive contains a link or special file")
                    path = safe_child(target, member.name)
                    if member.isdir():
                        path.mkdir(parents=True, exist_ok=True)
                    else:
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with archive.extractfile(member) as src, path.open("wb") as dst:
                            shutil.copyfileobj(src, dst)
                        path.chmod(0o755 if member.mode & 0o111 else 0o644)
            if process.wait() != 0:
                raise RuntimeError("git archive failed")
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()
            process.stdout.close()
        for parent, dirs, files in os.walk(target):
            os.chown(parent, 1000, 1000)
            for name in files:
                os.chown(Path(parent) / name, 1000, 1000)
        return target

    def build(self, release):
        # The existing web container supplies only public Next settings, never server secrets.
        javascript = """const fs=require('fs'),d=require('dotenv'); let e={};
for(const p of ['/workspace/.env','/workspace/apps/web/.env','/workspace/apps/web/.env.production','/workspace/apps/web/.env.local','/workspace/apps/web/.env.production.local']){if(fs.existsSync(p))Object.assign(e,d.parse(fs.readFileSync(p)))}
Object.assign(e,process.env); process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(e).filter(([k])=>/^NEXT_PUBLIC_[A-Z0-9_]+$/.test(k)))));"""
        public = json.loads(self.compose("exec", "-T", "web", "node", "-e", javascript, capture=True))
        build_env = self.control / "build.env"
        with build_env.open("w") as handle:
            os.chmod(build_env, 0o600)
            for key, value in public.items():
                if "\n" in value or "\r" in value:
                    raise RuntimeError("Invalid public build environment")
                handle.write(key + "=" + value + "\n")
        self.command(["docker", "run", "--rm", "--name", "helios-office-build", "--pull=never",
                      "--user", "1000:1000", "--cap-drop=ALL", "--security-opt=no-new-privileges",
                      "--memory=5g", "--memory-swap=5g", "--cpus=3", "--pids-limit=512",
                      "--mount", f"type=bind,src={release},dst=/workspace",
                      "--mount", f"type=bind,src={self.control / 'npm-cache'},dst=/npm-cache",
                      "--mount", f"type=bind,src={self.control / 'verify-build.sh'},dst=/helios-verify.sh,readonly",
                      "--workdir", "/workspace", "--env-file", build_env,
                      "-e", "NODE_OPTIONS=--max-old-space-size=4096", "-e", "TZ=Asia/Ho_Chi_Minh",
                      self.config["image"], "bash", "/helios-verify.sh"], timeout=2400)
        validate_links(release)
        for path in ("apps/api/dist/main.js", "apps/api/dist/worker.js", "apps/web/.next/BUILD_ID"):
            if not safe_child(release, path).is_file():
                raise RuntimeError("Missing runtime artifact: " + path)
        cache = safe_child(release, "apps/web/.next/cache")
        if cache.is_dir():
            shutil.rmtree(cache)

    def install_environment(self, release, sha):
        for relative in ENV_FILES:
            target = safe_child(release, relative)
            snapshot = self.control / "runtime-env" / relative
            if target.exists():
                target.unlink()
            if snapshot.is_file():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(snapshot, target)
                target.chmod(0o600)
        marker = safe_child(release, ".helios-revision")
        marker.write_text(sha + "\n")
        marker.chmod(0o644)

    def database(self, sql):
        return self.compose("exec", "-T", "postgres", "sh", "-c",
                            'psql -qAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d helios_office',
                            capture=True, input=sql.encode())

    def migrations(self, release):
        sql = '''SELECT json_build_object('name',migration_name,'checksum',checksum,'finished',finished_at IS NOT NULL)
FROM "_prisma_migrations" WHERE rolled_back_at IS NULL ORDER BY started_at;'''
        applied = [json.loads(line) for line in self.database(sql).splitlines()]
        directory = safe_child(release, "apps/api/prisma/migrations")
        files = {p.parent.name: p for p in directory.glob("*/migration.sql")}
        for row in applied:
            if not row["finished"]:
                raise RuntimeError("Unresolved failed migration: " + row["name"])
            path = files.get(row["name"])
            if not path or hashlib.sha256(path.read_bytes()).hexdigest() != row["checksum"]:
                raise RuntimeError("Applied migration missing or edited: " + row["name"])
        names = {row["name"] for row in applied}
        pending = [p for name, p in sorted(files.items()) if name not in names]
        tables = set(self.database("SELECT tablename FROM pg_tables WHERE schemaname='public';").splitlines())
        for path in pending:
            tables.update(additive_sql(path.read_text(), tables))
        previous_schema = Path(self.state["active_release"]) / "apps/api/prisma/schema.prisma"
        next_schema = safe_child(release, "apps/api/prisma/schema.prisma")
        if not pending and previous_schema.read_bytes() != next_schema.read_bytes():
            raise RuntimeError("Prisma schema changed without a database migration")
        return pending

    def backup(self, sha):
        stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        path = self.control / "backups" / (stamp + "-" + sha + ".dump")
        with path.open("xb") as handle:
            path.chmod(0o600)
            self.compose("exec", "-T", "postgres", "sh", "-c",
                         'pg_dump -U "$POSTGRES_USER" -Fc helios_office', stdout=handle)
        if path.stat().st_size < 100:
            raise RuntimeError("Database backup is empty")
        return path

    def apply_migrations(self, release):
        container = self.compose("ps", "-q", "postgres", capture=True)
        networks = json.loads(self.command(["docker", "inspect", "--format", "{{json .NetworkSettings.Networks}}", container], capture=True))
        if len(networks) != 1:
            raise RuntimeError("Unexpected database network")
        self.command(["docker", "run", "--rm", "--pull=never", "--network", next(iter(networks)),
                      "--env-file", self.root / "app.env", "-e", "NODE_ENV=production",
                      "--mount", f"type=bind,src={release},dst=/workspace", "--workdir", "/workspace/apps/api",
                      self.config["image"], "/workspace/node_modules/.bin/prisma", "migrate", "deploy"], timeout=300)

    def switch(self, release):
        temporary = self.root / "source.next"
        if temporary.is_symlink():
            temporary.unlink()
        elif temporary.exists():
            raise RuntimeError("Unexpected source.next file")
        temporary.symlink_to(release)
        temporary.replace(self.source)

    def recreate(self):
        self.compose("up", "-d", "--no-deps", "--force-recreate", "--pull", "never", "--no-build",
                     "--timeout", "20", "api", "web", "worker", timeout=180)

    def request(self, url):
        try:
            with urllib.request.urlopen(url, timeout=5) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as error:
            return error.code, error.read()

    def health(self, started, sha):
        deadline = time.monotonic() + 150
        consecutive = 0
        while time.monotonic() < deadline:
            try:
                status, body = self.request("http://127.0.0.1:14000/api/v1/health")
                health = json.loads(body)
                heartbeat = dt.datetime.fromisoformat(health["workerHeartbeatAt"].replace("Z", "+00:00")).timestamp()
                login, _ = self.request("http://127.0.0.1:13000/login")
                guard, _ = self.request("http://127.0.0.1:14000/api/v1/employees")
                if status == 200 and health["status"] == "ok" and heartbeat >= started and login == 200 and guard == 401:
                    consecutive += 1
                    if consecutive >= 3:
                        for service in ("api", "web", "worker"):
                            if self.compose("exec", "-T", service, "cat", "/workspace/.helios-revision", capture=True) != sha:
                                raise RuntimeError("Running source revision does not match candidate")
                        return
                else:
                    consecutive = 0
            except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
                consecutive = 0
            time.sleep(2)
        raise RuntimeError("New release failed login/guard/fresh worker health checks")

    def remove_release(self, path):
        protected = {Path(self.state[k]).resolve() for k in ("active_release", "previous_release") if self.state.get(k)}
        protected.add(self.source.resolve())
        if path.parent != self.releases or not RELEASE.fullmatch(path.name) or path.is_symlink() or path.resolve() in protected:
            raise RuntimeError("Refusing to remove a protected release")
        shutil.rmtree(path)

    def prune(self):
        for path in self.releases.iterdir():
            if path.is_dir() and RELEASE.fullmatch(path.name):
                protected = {self.state.get("active_release"), self.state.get("previous_release")}
                if str(path) not in protected:
                    self.remove_release(path)
        for path in sorted((self.control / "backups").glob("*.dump"), reverse=True)[3:]:
            if str(path) != self.state.get("failed_backup"):
                path.unlink()

    def rollback(self, pending):
        bridge = Standby(self) if pending.get("standby") else None
        if bridge and pending["standby"] == "preparing":
            # Failure before the primary was touched, including interrupted warm-up.
            bridge.route(False)
        else:
            if bridge:
                if not bridge.flag.exists():
                    bridge.ready(pending["previous_sha"])
                    bridge.route(True)
                bridge.drain(False)
            self.switch(Path(pending["previous_release"]))
            self.recreate()
            self.health(time.time(), pending["previous_sha"])
            if bridge:
                bridge.route(False)
        if bridge:
            bridge.cleanup()
        self.save(pending=None, failed_sha=pending["sha"], last_result="rolled_back", last_failure_at=now())
        print("ROLLBACK_OK", pending["previous_sha"], flush=True)

    def run(self):
        if self.state.get("pending"):
            self.rollback(self.state["pending"])
        bridge = Standby(self) if self.config.get("standby") else None
        if bridge:
            bridge.cleanup()
        self.prune()
        sha = self.latest()
        if sha == self.state["active_sha"]:
            print("UP_TO_DATE", sha, flush=True)
            return
        if sha == self.state.get("failed_sha") and not self.retry:
            print("FAILED_REVISION_SKIPPED", sha, flush=True)
            return
        self.git("fetch", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main", timeout=120)
        if self.git("rev-parse", "refs/remotes/origin/main", capture=True) != sha:
            print("MAIN_CHANGED_DURING_FETCH", flush=True)
            return
        self.git("merge-base", "--is-ancestor", self.state["active_sha"], sha)
        if shutil.disk_usage(self.root).free < 8 * 1024**3:
            raise RuntimeError("At least 8 GiB free is required before building a release")
        release = self.create_release(sha)
        self.save(last_result="building", building_sha=sha, build_started_at=now())
        try:
            self.migrations(release)
            self.build(release)
            self.install_environment(release, sha)
            pending_migrations = self.migrations(release)
            if self.latest() != sha:
                self.save(last_result="superseded", building_sha=None)
                self.remove_release(release)
                return
            backup = self.backup(sha)
            pending = {"sha": sha, "release": str(release), "previous_sha": self.state["active_sha"],
                       "previous_release": self.state["active_release"], "backup": str(backup)}
            if bridge:
                pending["standby"] = "preparing"
            self.save(pending=pending, building_sha=None)
            if bridge:
                bridge.start(pending)
            if pending_migrations:
                if not bridge:
                    self.compose("stop", "-t", "20", "api", "web", "worker", timeout=90)
                self.apply_migrations(release)
            if bridge:
                bridge.route(True)
                bridge.drain(False)
                self.save(pending=dict(pending, standby="replacing"))
            self.switch(release)
            self.recreate()
            self.health(time.time(), sha)
            if bridge:
                bridge.route(False)
            self.save(active_sha=sha, active_release=str(release), previous_release=pending["previous_release"],
                      previous_sha=pending["previous_sha"], pending=None, failed_sha=None, failed_backup=None,
                      last_result="deployed", deployed_at=now())
            print("DEPLOY_OK", sha, flush=True)
        except Exception as error:
            self.save(last_error=str(error), failed_sha=sha, building_sha=None, last_failure_at=now())
            if self.state.get("pending"):
                self.save(failed_backup=self.state["pending"]["backup"])
                self.rollback(self.state["pending"])
            else:
                self.save(last_result="build_or_preflight_failed")
            if not self.state.get("pending") and release.exists():
                self.remove_release(release)
            raise
        finally:
            subprocess.run(["docker", "rm", "-f", "helios-office-build"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        # Cleanup is deliberately outside rollback. A long connection may drain next tick.
        if bridge:
            bridge.cleanup()
        self.prune()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default="/opt/helios-office-test")
    parser.add_argument("--retry", action="store_true", help="retry a previously failed main revision")
    args = parser.parse_args()
    os.umask(0o077)
    with (Path(args.root) / "deploy/deploy.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("DEPLOY_ALREADY_RUNNING", flush=True)
            return
        Deployment(args.root, retry=args.retry).run()


if __name__ == "__main__":
    main()
