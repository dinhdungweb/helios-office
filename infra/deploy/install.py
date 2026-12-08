#!/usr/bin/env python3
"""CORE-31: one-time installation; does not enable deployment until --enable is used."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess

from deploy import ENV_FILES, SHA, atomic_json


def install(root, bundle, enable=False):
    os.umask(0o077)
    if os.geteuid() != 0:
        raise RuntimeError("Install as root through the existing server administration session")
    root = root.resolve()
    control, releases = root / "deploy", root / "releases"
    for name in ("compose.yaml", "infra.env", "app.env"):
        if not (root / name).is_file():
            raise RuntimeError("Missing existing production file: " + name)
    control.mkdir(mode=0o700, exist_ok=True)
    for name in ("backups", "runtime-env"):
        (control / name).mkdir(mode=0o700, exist_ok=True)
    cache = control / "npm-cache"
    cache.mkdir(mode=0o700, exist_ok=True)
    os.chown(cache, 1000, 1000)
    releases.mkdir(mode=0o755, exist_ok=True)
    releases.chmod(0o755)
    source = root / "source"
    compose = ["docker", "compose", "--project-directory", str(root), "--env-file", str(root / "infra.env"), "-f", str(root / "compose.yaml")]
    if not (control / "state.json").exists():
        if source.is_symlink() or not source.is_dir():
            raise RuntimeError("Initial source must be the current real production directory")
        sha = subprocess.check_output(["git", "-c", "safe.directory=" + str(source), "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
        if not SHA.fullmatch(sha):
            raise RuntimeError("Invalid current production revision")
        for relative in ENV_FILES:
            existing = source / relative
            if existing.is_file():
                saved = control / "runtime-env" / relative
                saved.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                shutil.copyfile(existing, saved)
                saved.chmod(0o600)
        repository = control / "repository.git"
        url = "https://github.com/dinhdungweb/helios-office.git"
        if not repository.exists():
            subprocess.run(["git", "clone", "--bare", url, str(repository)], check=True)
        subprocess.run(["git", "--git-dir", str(repository), "cat-file", "-e", sha + "^{commit}"], check=True)
        api = subprocess.check_output(compose + ["ps", "-q", "api"], text=True).strip()
        image = subprocess.check_output(["docker", "inspect", "--format", "{{.Image}}", api], text=True).strip()
        baseline = releases / ("baseline-" + sha)
        if baseline.exists():
            raise RuntimeError("Baseline path already exists; inspect before reinstalling")
        # Existing bind mounts retain the directory inode, so this does not restart the app.
        atomic_json(control / "config.json", {"repository": url, "branch": "main", "image": image})
        source.rename(baseline)
        try:
            source.symlink_to(baseline)
            (baseline / ".helios-revision").write_text(sha + "\n")
            (baseline / ".helios-revision").chmod(0o644)
            atomic_json(control / "state.json", {"active_sha": sha, "active_release": str(baseline),
                                                "previous_release": None, "pending": None, "last_result": "installed"})
        except Exception:
            if source.is_symlink():
                source.unlink()
            baseline.rename(source)
            raise
    for name in ("deploy.py", "verify-build.sh"):
        shutil.copyfile(bundle / name, control / name)
        (control / name).chmod(0o700 if name.endswith(".py") else 0o755)
    for name in ("helios-office-deploy.service", "helios-office-deploy.timer"):
        target = Path("/etc/systemd/system") / name
        shutil.copyfile(bundle / name, target)
        target.chmod(0o644)
    subprocess.run(["systemctl", "daemon-reload"], check=True)
    subprocess.run(["systemd-analyze", "verify", "/etc/systemd/system/helios-office-deploy.service",
                    "/etc/systemd/system/helios-office-deploy.timer"], check=True)
    if enable:
        subprocess.run(["systemctl", "enable", "--now", "helios-office-deploy.timer"], check=True)
    print("DEPLOYER_INSTALLED", "timer enabled" if enable else "timer not enabled")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path("/opt/helios-office-test"))
    parser.add_argument("--enable", action="store_true")
    options = parser.parse_args()
    install(options.root, Path(__file__).resolve().parent, options.enable)
