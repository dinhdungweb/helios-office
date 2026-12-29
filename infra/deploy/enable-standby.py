#!/usr/bin/env python3
"""One-time opt-in on the existing Office VPS, after installing the reviewed controller."""
import fcntl
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

from deploy import Deployment, Standby, atomic_json

ROOT = Path("/opt/helios-office-test")
VHOST = Path("/www/server/panel/vhost/nginx/office.sunrockgroup.vn.conf")
NGINX = ["/www/server/nginx/sbin/nginx", "-c", "/www/server/nginx/conf/nginx.conf"]


def render(web, routes, snippet):
    for text, port, count in ((web, "13000", 1), (routes, "14000", 2)):
        if text.count("proxy_pass http://127.0.0.1:" + port + ";") != count or "$hoff_web_port" in text:
            raise RuntimeError("Review existing Office proxy locations before installing")
    if web.count("include /opt/helios-office-test/https-routes.conf;") != 1:
        raise RuntimeError("Unexpected virtual host")
    return (web.replace("proxy_pass http://127.0.0.1:13000;", "proxy_pass http://127.0.0.1:$hoff_web_port;"),
            snippet + "\n" + routes.replace("proxy_pass http://127.0.0.1:14000;",
                                        "proxy_pass http://127.0.0.1:$hoff_api_port;"))


def replace_file(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data.encode())
        f.flush()
        os.fsync(f.fileno())
    Path(f.name).replace(path)


def reload_nginx():
    subprocess.run(NGINX + ["-t"], check=True)
    subprocess.run(NGINX + ["-s", "reload"], check=True)


if __name__ == "__main__":
    os.umask(0o077)
    app = Deployment(ROOT)
    with (app.control / "deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        app = Deployment(ROOT)
        bridge = Standby(app)
        if (app.state.get("pending") or app.state.get("building_sha") or bridge.flag.exists()
                or app.config.get("standby") or bridge.containers()):
            raise RuntimeError("Expected idle primary-only deployment")
        if (app.control / "deploy.py").read_bytes() != Path(__file__).with_name("deploy.py").read_bytes():
            raise RuntimeError("Install matching deploy.py first")
        routes = ROOT / "https-routes.conf"
        snippet = Path(__file__).with_name("standby.nginx").read_text()
        new_web, new_routes = render(VHOST.read_text(), routes.read_text(), snippet)
        backup = Path(tempfile.mkdtemp(prefix="before-standby-", dir=app.control))
        for path in (VHOST, routes, app.control / "config.json"):
            shutil.copy2(path, backup / path.name)
        print("CONFIG_BACKUP", backup, flush=True)
        try:
            replace_file(routes, new_routes)
            replace_file(VHOST, new_web)
            reload_nginx()
            for attempt in range(15):
                try:
                    bridge.verify_route(False)
                    break
                except (RuntimeError, subprocess.SubprocessError):
                    if attempt == 14:
                        raise
                    time.sleep(1)
            atomic_json(app.control / "config.json", dict(app.config, standby=True))
        except BaseException:
            for path in (VHOST, routes, app.control / "config.json"):
                replace_file(path, (backup / path.name).read_text())
            reload_nginx()
            raise
        print("STANDBY_ENABLED")
