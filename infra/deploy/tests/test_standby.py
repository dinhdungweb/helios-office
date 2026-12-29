"""CORE-31 routing, failure and recovery gates. No live Docker or HTTP calls."""
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import Mock, patch

from test_deploy import FakeDeployment, NEW, OLD
from deploy import Standby

ROOT = Path(__file__).resolve().parents[1]


class StandbyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = FakeDeployment(Path(tmp.name).resolve())
        self.app.config["standby"] = True
        self.bridge = Standby(self.app)
        self.events = []
        self.app.command = Mock(side_effect=self.command)
        self.app.compose = Mock()
        self.app.request = Mock(side_effect=lambda url: (
            (401, b"") if url.endswith("employees") else (200, b'{"status":"ok"}')))
        self.app.recreate = Mock(side_effect=self.replace_primary)
        for name in ("deploy.time.sleep", "deploy.subprocess.run"):
            p = patch(name)
            p.start()
            self.addCleanup(p.stop)

    def replace_primary(self):
        self.assertTrue(self.bridge.flag.exists())
        self.events.append("replace")

    def command(self, args, **kwargs):
        if args[:2] == ["docker", "exec"]:
            return OLD
        if args[:2] == ["docker", "ps"]:
            return "123" if self.app.compose.called else ""
        if args[:2] == ["docker", "rm"]:
            self.assertFalse(self.bridge.flag.exists())
            self.events.append("cleanup")
        if args[0] == "curl":
            if args[-1].endswith("route"):
                self.events.append("standby" if self.bridge.flag.exists() else "primary")
                return "13001:14001" if self.bridge.flag.exists() else "13000:14000"
            return "401" if args[-1].endswith("employees") else "200"
        return ""

    def test_replace_only_behind_checked_standby(self):
        self.app.run()
        self.assertEqual(self.events, ["primary", "standby", "replace", "primary", "primary", "cleanup"])
        self.assertEqual(self.app.state["active_sha"], NEW)
        self.assertEqual([c.args[-1] for c in self.app.compose.call_args_list], ["api", "web"])
        for c in self.app.compose.call_args_list:
            self.assertIn("--no-deps", c.args)
            self.assertIn("127.0.0.1:", str(c.args))
            self.assertIn("baseline-" + OLD, str(c.args))

    def test_warmup_failure_does_not_restart_primary(self):
        self.app.request.side_effect = OSError("offline")
        with self.assertRaisesRegex(RuntimeError, "Standby login"):
            self.app.run()
        self.app.recreate.assert_not_called()
        self.assertNotIn("standby", self.events)
        self.assertFalse(self.bridge.flag.exists())
        self.assertEqual(self.app.state["active_sha"], OLD)

    def test_bad_worker_restores_old_primary_before_releasing_standby(self):
        self.app.runtime_error = True
        with self.assertRaisesRegex(RuntimeError, "worker"):
            self.app.run()
        self.assertEqual(self.events, ["primary", "standby", "replace", "replace", "primary", "primary", "cleanup"])
        self.assertEqual(self.app.state["last_result"], "rolled_back")

    def test_interrupted_warmup_with_traffic_already_switched(self):
        self.bridge.flag.touch()
        self.app.rollback({"sha": NEW, "previous_sha": OLD, "standby": "preparing"})
        self.assertFalse(self.bridge.flag.exists())
        self.app.recreate.assert_not_called()

    def test_interrupted_primary_replacement(self):
        self.bridge.flag.touch()
        self.app.rollback({"sha": NEW, "previous_sha": OLD, "standby": "replacing",
                           "previous_release": self.app.state["active_release"]})
        self.assertEqual(self.events, ["replace", "primary"])
        self.assertFalse(self.bridge.flag.exists())

    def test_migration_no_writer_stop(self):
        self.app.migrations = Mock(return_value=["additive"])
        self.app.apply_migrations = Mock()
        self.app.run()
        self.app.apply_migrations.assert_called_once()
        self.assertTrue(all(c.args[0] == "run" for c in self.app.compose.call_args_list))

    def test_no_cleanup_while_selected_or_busy(self):
        self.bridge.flag.touch()
        with self.assertRaisesRegex(RuntimeError, "serving"):
            self.bridge.cleanup()
        self.bridge.flag.unlink()
        self.app.command.side_effect = lambda args, **kw: "busy" if args[0] == "ss" else self.command(args, **kw)
        with self.assertRaisesRegex(RuntimeError, "connections"):
            self.app.run()
        self.app.recreate.assert_not_called()
        self.assertNotIn("cleanup", self.events)

    def test_wrong_marker_cannot_trigger_recreate(self):
        self.app.command.side_effect = lambda args, **kw: ("13000:14000" if args[-1].endswith("route")
                                                            else self.command(args, **kw))
        with self.assertRaisesRegex(RuntimeError, "routing"):
            self.app.run()
        self.app.recreate.assert_not_called()
        self.assertFalse(self.bridge.flag.exists())

    def test_nginx_only_changes_web_api_socket(self):
        render = runpy.run_path(str(ROOT / "enable-standby.py"))["render"]
        snippet = (ROOT / "standby.nginx").read_text()
        web = "include /opt/helios-office-test/https-routes.conf;\nproxy_pass http://127.0.0.1:13000;"
        routes = "proxy_pass http://127.0.0.1:14000;\n" * 2 + "proxy_pass http://127.0.0.1:18088;"
        first, second = render(web, routes, snippet)
        self.assertIn("127.0.0.1:$hoff_web_port;", first)
        self.assertEqual(second.count("127.0.0.1:$hoff_api_port;"), 2)
        self.assertIn("127.0.0.1:18088;", second)
        with self.assertRaises(RuntimeError):
            render(first, second, snippet)
