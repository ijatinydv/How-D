"""Package the explicit production file list. No recordings or test grants."""
import json
import re
import shutil
import argparse
import os
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
FILES = ("manifest.json", "action.js", "index.mjs", "source.mjs", "catalog.mjs",
         "service.mjs", "practice.mjs", "library.mjs", "viewer.mjs", "tutor.mjs", "evidence.mjs", "scan.mjs", "download.mjs", "webm.mjs", "credits.html", "studio.css", "studio.html", "studio.mjs")


def index_catalog(lessons):
    """Publish only mapped video IDs, canvas geometry, cells and intervals."""
    path = lessons / "catalog.json"
    result = {}
    for entry in json.loads(path.read_bytes()) if path.is_file() else []:
        video = entry.get("youtubeId")
        if video is None:
            continue
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video) or video in result:
            raise ValueError("Invalid or duplicate catalog video")
        data = json.loads((lessons / entry["manifest"]).read_bytes())
        if data["id"] != entry["id"] or data["grid"] != {"cols": 80, "rows": 45}:
            raise ValueError("Incompatible index")
        result[video] = {
            "canvas": data["canvas"], "durationMs": data["media"]["durationMs"],
            "events": [[e["startMs"], e["endMs"], e["cells"]]
                       for e in data["events"] if e["cells"]],
        }
    return result


def guide_permission(url):
    if not re.fullmatch(r"https://[a-z0-9]+(?:-[a-z0-9]+)*\.onrender\.com/?", url):
        raise ValueError("Expected an HTTPS onrender.com service URL")
    return url.rstrip("/") + "/*"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--web", action="store_true", help="Copy the ZIP to the website")
    parser.add_argument("--guide-url", type=guide_permission, default=os.getenv("HOWD_TUTOR_URL") or None, help="Optional Render guide service URL")
    args = parser.parse_args()
    source = ROOT / "extension"
    archive = ROOT / "dist/howd-chrome.zip"
    archive.parent.mkdir(exist_ok=True)
    with ZipFile(archive, "w", ZIP_DEFLATED) as package:
        catalog = json.loads((source / "catalog.json").read_bytes())
        catalog.update(index_catalog(ROOT / "web/public/lessons"))
        package.writestr("catalog.json", json.dumps(catalog, separators=(",", ":")))
        for name in FILES:
            if name == "manifest.json" and args.guide_url:
                manifest = json.loads((source / name).read_bytes())
                manifest["optional_host_permissions"].append(args.guide_url)
                package.writestr(name, json.dumps(manifest, indent=2))
            else:
                package.write(source / name, name)
    with ZipFile(archive) as package:
        manifest = json.loads(package.read("manifest.json"))
        assert package.testzip() is None
        assert set(package.namelist()) == set(FILES) | {"catalog.json"}
        assert set(manifest["permissions"]) == {"activeTab", "scripting", "tabCapture"}
        assert not manifest.get("host_permissions")
    if args.web:
        shutil.copyfile(archive, ROOT / "web/public/howd-chrome.zip")
    print(archive)


if __name__ == "__main__":
    main()
