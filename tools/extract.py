#!/usr/bin/env python3
"""Read configured local Git repositories and write their matching history to data/raw.json."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config.json"


def fail(message):
    raise SystemExit(message)


def load_config():
    if not CONFIG_PATH.exists():
        fail("Missing config.json. Copy config.example.json to config.json and edit it first.")
    try:
        config = json.loads(CONFIG_PATH.read_text())
    except (OSError, json.JSONDecodeError) as error:
        fail(f"Could not read config.json: {error}")
    for key in ("year", "authorEmail", "repositoryRoots"):
        if key not in config:
            fail(f"config.json must define {key}.")
    if not isinstance(config["year"], int) or not 1 <= config["year"] <= 9998:
        fail("config.json year must be an integer between 1 and 9998.")
    if not isinstance(config["authorEmail"], str) or not config["authorEmail"]:
        fail("config.json authorEmail must be a non-empty email address.")
    if not isinstance(config["repositoryRoots"], list) or not config["repositoryRoots"]:
        fail("config.json repositoryRoots must be a non-empty list of folders.")
    return config


def git(directory, *args):
    try:
        result = subprocess.run(
            ["git", "-C", str(directory), *args],
            check=True, capture_output=True, text=True, errors="replace"
        )
    except (OSError, subprocess.CalledProcessError) as error:
        fail(f"Could not read Git history in {directory}: {error}")
    return result.stdout


def find_repositories(config):
    excluded = set(config.get("excludedRepositories", []))
    found = {}
    for configured_root in config["repositoryRoots"]:
        root = Path(configured_root).expanduser().resolve()
        if not root.is_dir():
            fail(f"Repository root does not exist or is not a folder: {root}")
        candidates = [root] if (root / ".git").exists() else sorted(root.iterdir())
        for directory in candidates:
            if directory.name in excluded or not (directory / ".git").exists():
                continue
            if directory.name in found:
                fail(f"Found multiple repositories named {directory.name}; use distinct folder names.")
            found[directory.name] = directory
    if not found:
        fail("No Git repositories found. Set repositoryRoots to a folder containing cloned repositories.")
    return found


def main():
    config = load_config()
    agents = {email.lower(): name for email, name in config.get("agents", {}).items()}
    user_email = config["authorEmail"].lower()
    author_name = config.get("authorName", "You")
    projects, seen = {}, set()

    for folder, directory in find_repositories(config).items():
        rows = git(
            directory, "log", "HEAD", "--branches", "--remotes", "--tags", "--no-merges",
            "--format=%H%x1f%at%x1f%ae%x1f%s"
        ).splitlines()
        commits = []
        for line in rows:
            commit, timestamp, email, subject = line.split("\x1f", 3)
            email = email.lower()
            who = author_name if email == user_email else agents.get(email)
            if who is None or commit in seen:
                continue
            seen.add(commit)
            commits.append([int(timestamp), who, subject[:110]])
        if commits:
            projects[folder] = {"commits": sorted(commits), "tags": []}
            projects[folder]["tags"] = git(directory, "tag", "--sort=-creatordate").split()[:1]
            print(f"{len(commits):5} matching commits  {folder}")

    if not projects:
        fail("No commits matched authorEmail or agents in config.json.")
    output = ROOT / "data" / "raw.json"
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps({"year": config["year"], "projects": projects}, ensure_ascii=False))
    print(f"Wrote {len(projects)} repositories to {output}")


if __name__ == "__main__":
    main()
