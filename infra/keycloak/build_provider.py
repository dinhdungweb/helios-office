"""Compile the email provider against the installed Keycloak image, offline."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

IMAGE = "quay.io/keycloak/keycloak:26.6.2"
HERE = Path(__file__).resolve().parent


def build_provider(destination):
    destination.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as output:
        subprocess.run([
            "docker", "run", "--rm", "--network=none", "--pull=never", "--entrypoint", "java",
            "--user", f"{os.getuid()}:{os.getgid()}",
            "-v", f"{HERE}/provider:/src:ro", "-v", f"{output}:/out",
            IMAGE, "-cp", "/opt/keycloak/lib/lib/main/*", "-m", "jdk.compiler/com.sun.tools.javac.Main",
            "-proc:none", "-d", "/out", "/src/HOfficeEmailFactory.java"
        ], check=True)
        with zipfile.ZipFile(destination / "hoffice-email.jar", "x") as jar:
            for path in sorted(Path(output).rglob("*.class")):
                jar.write(path, path.relative_to(output))
            jar.writestr("META-INF/services/org.keycloak.email.EmailTemplateProviderFactory",
                         "vn.helios.office.HOfficeEmailFactory\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    build_provider(parser.parse_args().destination)
