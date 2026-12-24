#!/usr/bin/env python3
"""Build visualization data from config.json and local Git history."""
import datetime as dt
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def fail(message):
    raise SystemExit(message)


def main():
    config_path, raw_path = ROOT / "config.json", ROOT / "data" / "raw.json"
    if not config_path.exists() or not raw_path.exists():
        fail("Run python3 tools/extract.py first; config.json and data/raw.json are required.")
    try:
        config = json.loads(config_path.read_text())
        raw = json.loads(raw_path.read_text())
    except (OSError, json.JSONDecodeError) as error:
        fail(f"Could not read setup data: {error}")
    year = config["year"]
    if raw.get("year") != year:
        fail("The history data was generated for a different year; rerun tools/extract.py.")

    district_config = config.get("districts") or {"projects": {"name": "My Projects", "color": "#82948a"}}
    projects_config = config.get("projects", {})
    projects_by_district = {key: [] for key in district_config}
    project_data, seen_ids = [], set()

    for folder, history in raw["projects"].items():
        options = projects_config.get(folder, {})
        district = options.get("district", next(iter(district_config)))
        if district not in district_config:
            fail(f"Project {folder} uses unknown district {district!r}.")
        project_id = re.sub(r"[^a-z0-9-]+", "-", folder.lower()).strip("-")
        if not project_id or project_id in seen_ids:
            fail(f"Repository folder names must produce unique project IDs: {folder}")
        seen_ids.add(project_id)
        commits = history["commits"]
        days, hours = {}, Counter()
        for timestamp, _who, _subject in commits:
            moment = dt.datetime.fromtimestamp(timestamp)
            offset = (moment.date() - dt.date(year, 1, 1)).days
            mask, count = days.get(offset, (0, 0))
            days[offset] = (mask | 1 << moment.hour, count + 1)
            hours[moment.hour] += 1
        project = {
            "id": project_id,
            "name": options.get("name", folder.replace("-", " ").title()),
            "d": district,
            "about": options.get("about", "A project from your Git history."),
            "floors": [[day, *days[day]] for day in sorted(days)],
            "commits": len(commits),
            "hour": hours.most_common(1)[0][0] if hours else 12,
            "agents": sum(who != config.get("authorName", "You") for _, who, _ in commits),
            "tag": (history.get("tags") or [None])[0],
            "next": None,
            "last": [
                [(dt.datetime.fromtimestamp(timestamp).date() - dt.date(year, 1, 1)).days, subject]
                for timestamp, _who, subject in sorted(commits, reverse=True)[:3]
            ],
        }
        project_data.append(project)
        projects_by_district[district].append(project)

    if not project_data:
        fail("No projects found in data/raw.json.")
    if len(project_data) > 96:
        fail("The city layout supports up to 96 repositories; exclude some or combine repositories.")

    district_data = {}
    grid = [(column, row) for row in range(-2, 3) for column in range(-2, 3) if (column, row) != (0, 0)]
    block_index = 0
    for key, info in district_config.items():
        blocks_needed = (len(projects_by_district[key]) + 3) // 4
        if block_index + blocks_needed > len(grid):
            fail("The city layout supports up to 24 project districts/blocks; simplify your district groups.")
        blocks = grid[block_index:block_index + blocks_needed]
        block_index += blocks_needed
        color = info.get("color", "#82948a")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
            fail(f"District {key} color must be a hex color such as #82948a.")
        district_data[key] = {"name": info.get("name", key.title()), "blocks": blocks, "walls": [color]}

    start = dt.date(year, 1, 1)
    year_days = [0] * (dt.date(year + 1, 1, 1) - start).days
    active_days = set()
    for project in project_data:
        for day, _hours, count in project["floors"]:
            if 0 <= day < len(year_days):
                year_days[day] += count
                active_days.add(day)
    city = {
        "year": year,
        "projects": project_data,
        "districts": district_data,
        "days": year_days,
        "total": sum(year_days),
        "active": len(active_days),
    }
    (ROOT / "src" / "city.json").write_text(json.dumps(city, ensure_ascii=False))
    print(f"Wrote {len(project_data)} projects, {city['total']} commits, {city['active']} active days for {year}.")


if __name__ == "__main__":
    main()
