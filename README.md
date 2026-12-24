# Git Year City

Turn a year of your Git activity into a walkable 3D city. Each repository is a building; each day with a commit adds a floor. The page bundles into one HTML file that works offline.

## Make your own city

You need Python 3, Node.js, npm, and local clones of the repositories you want to include. History is read from those local clones; this tool does not connect to GitHub or upload your data.

1. Copy `config.example.json` to `config.json`.
2. Set `year`, your Git commit `authorEmail`, and `authorName`.
3. Set `repositoryRoots` to folders containing your cloned repositories. A root can also be one repository. Tilde paths such as `~/projects` are supported.
4. Optionally add agent commit emails to `agents`, skip repositories by folder name in `excludedRepositories`, and configure district colors/names and project names/descriptions in `districts` and `projects`.
5. Install dependencies and generate your city:

```bash
npm install
python3 tools/extract.py
python3 tools/build_data.py
npm run build
```

Open `Year City.html` in a browser. Drag to look around, select a building to see its history, use Find to visit a project, or scrub the timeline to move through the year.

The generated `config.json`, raw commit history, city data, HTML, and screenshots are ignored by Git. The page and data include project names and commit messages from your local repositories; review them before sharing the generated HTML. Don't commit private config or generated data if you want to keep those details private.

Each configured repository root is scanned one folder deep. Repositories with the same folder name are rejected because folder names identify projects. The city layout supports up to 96 repositories across 24 project districts/blocks.

## Development

Run `npm run build` after generating `src/city.json` to rebundle the standalone HTML. `npm run film` renders a video and additionally requires Google Chrome and ffmpeg with libx264 support.

Run the local-history pipeline tests with `python3 -m unittest discover -s tests -v`.
