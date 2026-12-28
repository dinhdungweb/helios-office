"""Package the same assets during the existing release checks as on the Keycloak host."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "keycloak"))
from build_theme import build


class PasswordThemeAssets(unittest.TestCase):
    def test_keycloak_theme_package(self):
        with tempfile.TemporaryDirectory() as work:
            build(Path(work))
            theme = Path(work) / "hoffice"
            css = (theme / "login/resources/login.css").read_text(encoding="utf-8")
            for selector in (".login-page", ".login-card", ".login-field", ".login-submit"):
                self.assertIn(selector, css)
            self.assertEqual(len(list((theme / "login/resources/files").glob("*.woff2"))), 3)
            for template in ("login/info", "login/login-update-password", "login/error",
                             "email/text/executeActions", "email/html/executeActions"):
                self.assertTrue((theme / (template + ".ftl")).is_file())
            for part in ("text", "html"):
                email = (theme / "email" / part / "executeActions.ftl").read_text(encoding="utf-8")
                self.assertIn("${link}", email)
                self.assertNotIn("realmName", email)
