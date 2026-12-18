"""CORE-31 failure injection: never point production at an unverified build."""
import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from deploy import Deployment, additive_sql, atomic_json, safe_child, validate_links

OLD, NEW, LATER = "a" * 40, "b" * 40, "c" * 40


class MigrationCompatibility(unittest.TestCase):
    def test_new_tables_and_their_foreign_keys(self):
        sql = '''CREATE TABLE "New" ("id" TEXT NOT NULL, "employeeId" TEXT);
        ALTER TABLE "New" ADD CONSTRAINT "fk" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;'''
        self.assertEqual(additive_sql(sql, {"Employee"}), {"New"})

    def test_add_nullable_or_defaulted_column(self):
        additive_sql('ALTER TABLE "Employee" ADD COLUMN "memo" TEXT;', {"Employee"})
        additive_sql('ALTER TABLE "Employee" ADD COLUMN "count" INT NOT NULL DEFAULT 0;', {"Employee"})

    def test_required_column_without_default_is_not_backward_compatible(self):
        with self.assertRaises(RuntimeError):
            additive_sql('ALTER TABLE "Employee" ADD COLUMN "memo" TEXT NOT NULL;', {"Employee"})

    def test_quoted_default_word_is_not_a_default(self):
        with self.assertRaises(RuntimeError):
            additive_sql('ALTER TABLE "Employee" ADD COLUMN "memo" TEXT COLLATE "DEFAULT" NOT NULL;', {"Employee"})

    def test_each_added_column_needs_its_own_default(self):
        with self.assertRaises(RuntimeError):
            additive_sql('ALTER TABLE "Employee" ADD COLUMN "a" INT NOT NULL DEFAULT 0, ADD COLUMN "b" INT NOT NULL;', {"Employee"})

    def test_destructive_changes_and_backfills_are_rejected(self):
        for sql in ('DROP TABLE "Employee";', 'TRUNCATE "Employee";',
                    'DELETE FROM "Employee";', 'UPDATE "Employee" SET "name"=\'x\';',
                    'ALTER TABLE "Employee" RENAME COLUMN "id" TO "other";',
                    'ALTER TABLE "Employee" ADD COLUMN "a" TEXT, DROP COLUMN "name";',
                    'ALTER TABLE "Employee" ALTER COLUMN "name" TYPE INT;',
                    'DO $$ BEGIN DELETE FROM "Employee"; END $$;'):
            with self.subTest(sql=sql), self.assertRaises(RuntimeError):
                additive_sql(sql, {"Employee"})

    def test_dropping_not_null_only_is_backward_compatible(self):
        additive_sql('ALTER TABLE "UserAccount" ALTER COLUMN "email" DROP NOT NULL;', {"UserAccount"})
        for sql in ('ALTER TABLE "UserAccount" ALTER COLUMN "email" SET NOT NULL;',
                    'ALTER TABLE "UserAccount" ALTER COLUMN "email" DROP DEFAULT;',
                    'ALTER TABLE "UserAccount" ALTER COLUMN "email" DROP NOT NULL, DROP COLUMN "name";',
                    'ALTER TABLE "UserAccount" ALTER COLUMN "email" TYPE TEXT;'):
            with self.subTest(sql=sql), self.assertRaises(RuntimeError):
                additive_sql(sql, {"UserAccount"})

    def test_constraints_on_existing_tables_require_controlled_change(self):
        with self.assertRaises(RuntimeError):
            additive_sql('ALTER TABLE "Employee" ADD CONSTRAINT "uniq" UNIQUE ("name");', {"Employee"})
        with self.assertRaises(RuntimeError):
            additive_sql('CREATE UNIQUE INDEX "uniq" ON "Employee" ("name");', {"Employee"})

    def test_unique_index_on_a_table_created_in_the_same_migration_is_additive(self):
        sql = 'CREATE TABLE "Run" ("id" TEXT, "cycle" TEXT, "status" TEXT); CREATE UNIQUE INDEX "active" ON "Run" ("cycle") WHERE "status" IN (\'queued\', \'running\');'
        self.assertEqual(additive_sql(sql, {"Employee"}), {"Run"})

    def test_unique_index_cannot_use_an_unrelated_existing_table(self):
        with self.assertRaises(RuntimeError):
            additive_sql('CREATE TABLE "Run" ("id" TEXT); CREATE UNIQUE INDEX "uniq" ON "Employee" ("name");', {"Employee"})

    def test_non_unique_index_and_comments_are_allowed(self):
        additive_sql('-- index only\nCREATE INDEX "idx" ON "Employee" ("name"); /* done */', {"Employee"})

    def test_literals_do_not_split_statements(self):
        self.assertEqual(additive_sql('CREATE TABLE "New" ("memo" TEXT DEFAULT \'DROP TABLE x;\');', set()), {"New"})

    def test_existing_table_cannot_be_misclassified_as_new(self):
        with self.assertRaises(RuntimeError):
            additive_sql('CREATE TABLE "Employee" ("id" TEXT);', {"Employee"})


class FakeDeployment(Deployment):
    def __init__(self, root):
        self.root = root
        self.control = root / "deploy"
        self.control.mkdir()
        (self.control / "backups").mkdir()
        self.releases = root / "releases"
        self.releases.mkdir()
        self.repository = self.control / "repository.git"
        old = self.releases / ("baseline-" + OLD)
        old.mkdir()
        self.source = root / "source"
        self.source.symlink_to(old)
        self.state_path = self.control / "state.json"
        self.state = {"active_sha": OLD, "active_release": str(old), "previous_release": None, "pending": None}
        atomic_json(self.state_path, self.state)
        self.config = {"image": "node:test"}
        self.retry = False
        self.target = NEW
        self.calls = []
        self.build_error = False
        self.runtime_error = False
        self.superseded = False
        self.lookups = 0

    def latest(self):
        self.lookups += 1
        return LATER if self.superseded and self.lookups > 1 else self.target

    def git(self, *args, **kwargs):
        self.calls.append(("git", args))
        return self.target if args[0] == "rev-parse" else ""

    def create_release(self, sha):
        path = self.releases / sha
        path.mkdir(exist_ok=True)
        return path

    def migrations(self, release):
        return []

    def build(self, release):
        self.calls.append(("build", release.name))
        if self.build_error:
            raise RuntimeError("injected compiler failure")

    def backup(self, sha):
        self.calls.append(("backup", sha))
        path = self.control / "backups" / (sha + ".dump")
        path.write_bytes(b"QA snapshot")
        return path

    def recreate(self):
        self.calls.append(("recreate", self.source.resolve().name))

    def health(self, started, sha):
        self.calls.append(("health", sha))
        if self.runtime_error and sha == self.target:
            raise RuntimeError("injected unhealthy worker")


class DeploymentFailures(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name).resolve()
        self.runner = FakeDeployment(self.root)
        self.cleanup = patch("deploy.subprocess.run", return_value=subprocess.CompletedProcess([], 0))
        self.cleanup.start()

    def tearDown(self):
        self.cleanup.stop()
        self.temp.cleanup()

    def test_success_switches_only_after_build_and_backup(self):
        self.runner.run()
        self.assertEqual(self.runner.source.resolve(), self.runner.releases / NEW)
        self.assertEqual(self.runner.state["active_sha"], NEW)
        self.assertLess(self.runner.calls.index(("build", NEW)), self.runner.calls.index(("backup", NEW)))
        self.assertLess(self.runner.calls.index(("backup", NEW)), self.runner.calls.index(("recreate", NEW)))

    def test_build_failure_never_restarts_live_services(self):
        original = self.runner.source.resolve()
        self.runner.build_error = True
        with self.assertRaisesRegex(RuntimeError, "compiler"):
            self.runner.run()
        self.assertEqual(self.runner.source.resolve(), original)
        self.assertFalse(any(call[0] in ("recreate", "backup") for call in self.runner.calls))
        self.assertFalse((self.runner.releases / NEW).exists())

    def test_unhealthy_release_rolls_app_back_without_restoring_database(self):
        original = self.runner.source.resolve()
        self.runner.runtime_error = True
        with self.assertRaisesRegex(RuntimeError, "worker"):
            self.runner.run()
        self.assertEqual(self.runner.source.resolve(), original)
        self.assertEqual(self.runner.state["active_sha"], OLD)
        self.assertEqual(self.runner.state["failed_sha"], NEW)
        self.assertEqual(self.runner.state["last_result"], "rolled_back")
        self.assertTrue(Path(self.runner.state["failed_backup"]).exists())
        self.assertFalse((self.runner.releases / NEW).exists())

    def test_failed_revision_does_not_build_every_minute(self):
        self.runner.state["failed_sha"] = NEW
        self.runner.run()
        self.assertEqual(self.runner.calls, [])

    def test_new_push_during_build_cannot_activate_outdated_commit(self):
        self.runner.superseded = True
        self.runner.run()
        self.assertEqual(self.runner.state["active_sha"], OLD)
        self.assertFalse(any(call[0] == "recreate" for call in self.runner.calls))
        self.assertFalse((self.runner.releases / NEW).exists())

    def test_interrupted_switch_is_recovered_before_next_deployment(self):
        candidate = self.runner.releases / NEW
        candidate.mkdir()
        pending = {"sha": NEW, "previous_sha": OLD, "previous_release": self.runner.state["active_release"]}
        self.runner.state["pending"] = pending
        self.runner.switch(candidate)
        self.runner.target = OLD
        self.runner.run()
        self.assertEqual(self.runner.source.resolve().name, "baseline-" + OLD)
        self.assertIsNone(self.runner.state["pending"])
        self.assertIn(("recreate", "baseline-" + OLD), self.runner.calls)

    def test_keep_only_current_and_one_previous_release(self):
        outside = self.runner.releases / "user-upload"
        outside.mkdir()
        self.runner.run()
        self.runner.target, self.runner.lookups = LATER, 0
        self.runner.run()
        self.assertEqual({p.name for p in self.runner.releases.iterdir()}, {NEW, LATER, "user-upload"})

    def test_cannot_delete_current_source_even_if_journal_is_pending(self):
        candidate = self.runner.releases / NEW
        candidate.mkdir()
        self.runner.switch(candidate)
        with self.assertRaises(RuntimeError):
            self.runner.remove_release(candidate)

    def test_retain_three_database_backups_and_failed_migration_snapshot(self):
        backups = self.runner.control / "backups"
        for index in range(6):
            (backups / f"{index}.dump").write_bytes(b"QA")
        self.runner.state["failed_backup"] = str(backups / "0.dump")
        self.runner.prune()
        self.assertEqual({p.name for p in backups.iterdir()}, {"0.dump", "3.dump", "4.dump", "5.dump"})


class FilesystemSafety(unittest.TestCase):
    def test_runtime_env_write_cannot_follow_a_build_symlink(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "release"
            root.mkdir()
            (root / "apps").symlink_to(Path(temp) / "outside")
            with self.assertRaises(RuntimeError):
                safe_child(root, "apps/web/.env")

    def test_path_traversal_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            for path in ("../app.env", "/etc/passwd"):
                with self.subTest(path=path), self.assertRaises(RuntimeError):
                    safe_child(Path(temp), path)

    def test_internal_npm_links_are_allowed_external_links_are_not(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "actual").mkdir()
            (root / "internal").symlink_to("actual")
            validate_links(root)
            (root / "external").symlink_to("/etc")
            with self.assertRaises(RuntimeError):
                validate_links(root)

    def test_archive_rejects_links_before_root_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            runner = FakeDeployment(Path(temp))
            data = io.BytesIO()
            with tarfile.open(fileobj=data, mode="w") as archive:
                entry = tarfile.TarInfo("apps")
                entry.type, entry.linkname = tarfile.SYMTYPE, "/etc"
                archive.addfile(entry)
            process = Mock(stdout=io.BytesIO(data.getvalue()))
            process.poll.return_value = 0
            with patch("deploy.subprocess.Popen", return_value=process), self.assertRaises(RuntimeError):
                Deployment.create_release(runner, NEW)


if __name__ == "__main__":
    unittest.main()
