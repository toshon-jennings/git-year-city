import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from shutil import copy2


SOURCE = Path(__file__).resolve().parents[1]
TRAILER = "Co-authored-by: copilot-swe-agent[bot] <198982749+Copilot@users.noreply.github.com>"


class HistoryPipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.app = self.root / "app"
        (self.app / "tools").mkdir(parents=True)
        (self.app / "src").mkdir()
        for name in ("extract.py", "build_data.py"):
            copy2(SOURCE / "tools" / name, self.app / "tools" / name)
        self.repositories = self.root / "repositories"
        self.repositories.mkdir()
        self._create_repository("demo-app", "you@example.com", "2024-01-03T10:00:00+00:00")
        self._create_repository("notes", "you@example.com", "2024-01-03T10:00:00+00:00")
        self._commit(
            self.repositories / "demo-app",
            "agent work",
            "agent@example.com",
            "Agent",
            "2024-12-30T21:00:00+00:00",
            "agent.txt",
        )
        self._commit(
            self.repositories / "demo-app",
            "unmatched author work",
            "other@example.com",
            "Other",
            "2024-12-31T12:00:00+00:00",
            "other.txt",
        )
        self.config = {
            "year": 2024,
            "authorEmail": "you@example.com",
            "authorName": "You",
            "repositoryRoots": [str(self.repositories)],
            "agents": {"agent@example.com": "Agent"},
            "districts": {"software": {"name": "Software", "color": "#82948a"}},
            "projects": {
                "demo-app": {
                    "name": "Demo App",
                    "about": "Fixture project",
                    "district": "software",
                }
            },
        }
        self._write_config()

    def tearDown(self):
        self.temp.cleanup()

    def _create_repository(self, name, email, date):
        repository = self.repositories / name
        repository.mkdir()
        subprocess.run(["git", "init", "-q", str(repository)], check=True)
        (repository / "README").write_text(name)
        subprocess.run(["git", "-C", str(repository), "add", "README"], check=True)
        self._commit(repository, "initial", email, "Fixture", date, "README")

    @staticmethod
    def _commit(repository, message, email, name, date, filename):
        path = repository / filename
        if not path.exists():
            path.write_text(message)
        subprocess.run(["git", "-C", str(repository), "add", filename], check=True)
        env = os.environ | {
            "GIT_AUTHOR_NAME": name,
            "GIT_AUTHOR_EMAIL": email,
            "GIT_COMMITTER_NAME": name,
            "GIT_COMMITTER_EMAIL": email,
            "GIT_AUTHOR_DATE": date,
            "GIT_COMMITTER_DATE": date,
        }
        subprocess.run(
            [
                "git", "-C", str(repository), "-c", "commit.gpgsign=false",
                "commit", "-qm", f"{message}\n\n{TRAILER}",
            ],
            env=env,
            check=True,
        )

    def _write_config(self):
        (self.app / "config.json").write_text(json.dumps(self.config))

    def _run_tool(self, name, success=True):
        result = subprocess.run(
            ["python3", str(self.app / "tools" / name)],
            text=True,
            capture_output=True,
        )
        self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
        return result

    def test_extracts_and_builds_configured_user_and_agent_history(self):
        self._run_tool("extract.py")
        raw = json.loads((self.app / "data" / "raw.json").read_text())
        self.assertEqual(raw["year"], 2024)
        self.assertEqual(len(raw["projects"]["demo-app"]["commits"]), 2)
        self.assertEqual(len(raw["projects"]["notes"]["commits"]), 1)

        self._run_tool("build_data.py")
        city = json.loads((self.app / "src" / "city.json").read_text())
        self.assertEqual(city["year"], 2024)
        self.assertEqual(len(city["days"]), 366)
        self.assertEqual(city["total"], 3)
        self.assertEqual(city["active"], 2)
        project = next(project for project in city["projects"] if project["id"] == "demo-app")
        self.assertEqual(project["name"], "Demo App")
        self.assertEqual(project["agents"], 1)
        self.assertEqual(project["floors"][-1][0], 364)

    def test_rejects_projects_assigned_to_unknown_district(self):
        self._run_tool("extract.py")
        self.config["projects"]["demo-app"]["district"] = "missing"
        self._write_config()

        result = self._run_tool("build_data.py", success=False)
        self.assertIn("unknown district", result.stderr)
        self.assertFalse((self.app / "src" / "city.json").exists())


if __name__ == "__main__":
    unittest.main()
