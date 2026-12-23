"""Preview a local art recording in an isolated copy of the static player."""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from howd.ingest import IngestError, MAX_BYTES
from howd.package import ROOT, build, inspect


def prepare(source: Path, workspace: Path, export: Path) -> Path:
    if not (export / "index.html").is_file():
        raise ValueError("Build the player first with npm.cmd --prefix web run build")
    if not source.is_file() or source.suffix.lower() != ".mp4":
        raise ValueError("Choose a local MP4 recording")
    if source.stat().st_size > MAX_BYTES:
        raise ValueError("Choose a recording up to 200 MiB")
    site = workspace / "site"
    shutil.copytree(export, site, ignore=shutil.ignore_patterns("lessons"))
    shutil.copyfile(source, workspace / "art.mp4")
    (workspace / "art.json").write_text(json.dumps({
        "title": source.stem, "category": "art"
    }), encoding="utf8")
    manifest = build("art", configs=workspace, recordings=workspace,
                     lessons=site / "lessons", unreviewed=True)
    count = inspect(manifest)["events"]
    print(f"Detected {count} changes." if count else
          "No edits detected. Try a fixed view with longer pauses between strokes.", flush=True)
    return site


def serve_command(site: Path, port: int):
    return ["node", str(ROOT / "web/node_modules/serve/build/main.js"), str(site),
            "--listen", f"tcp://127.0.0.1:{port}", "--no-clipboard", "--no-port-switching"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("--port", type=int, default=4174)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Use a port between 1 and 65535")
    cache = ROOT / ".cache"
    cache.mkdir(exist_ok=True)
    try:
        with tempfile.TemporaryDirectory(dir=cache, prefix="preview-") as folder:
            print("Indexing locally…", flush=True)
            site = prepare(args.video, Path(folder), ROOT / "web/out")
            print(f"Preview at http://127.0.0.1:{args.port}/demo/ — press Ctrl+C to stop.", flush=True)
            subprocess.run(serve_command(site, args.port), check=True,
                           env={**os.environ, "NO_UPDATE_CHECK": "1"})
    except KeyboardInterrupt:
        pass
    except (IngestError, ValueError, OSError, subprocess.CalledProcessError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
