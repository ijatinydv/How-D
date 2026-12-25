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
         "service.mjs", "practice.mjs", "personalized.mjs", "checkpoint.mjs", "library.mjs", "viewer.mjs", "tutor.mjs", "evidence.mjs", "scan.mjs", "download.mjs", "webm.mjs", "credits.html", "studio.css", "studio.html", "studio.mjs", "icon.svg",
         "favicon.ico", "icon-16.png", "icon-32.png", "icon-48.png", "icon-128.png",
         "fonts/newsreader.woff2", "fonts/ibm-plex-sans.woff2", "fonts/ibm-plex-mono.woff2", "fonts/OFL.txt")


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


def check_demos(folder):
    """Fail the production build before a missing asset becomes a public 404."""
    catalog = json.loads((folder / "catalog.json").read_bytes())
    ids = [item["id"] for item in catalog]
    if len(set(ids)) != len(ids) or not {"portrait", "button", "equation"} <= set(ids):
        raise ValueError("Expected unique lessons including portrait, button and equation")
    for item in catalog:
        path = (folder / item["manifest"]).resolve()
        if not path.is_relative_to(folder.resolve()):
            raise ValueError("Manifest outside lesson directory")
        lesson = json.loads(path.read_bytes())
        if lesson["id"] != item["id"] or not lesson["events"]:
            raise ValueError(f"Invalid demo manifest {path}")
        names = [lesson["media"]["src"], lesson["media"]["poster"]]
        names.extend(e["thumbnail"] for e in lesson["events"] if e.get("thumbnail"))
        for name in names:
            asset = (path.parent / name).resolve()
            if not asset.is_relative_to(path.parent) or not asset.is_file() or not asset.stat().st_size:
                raise ValueError(f"Missing or invalid demo asset {asset}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--web", action="store_true", help="Copy the ZIP to the website")
    parser.add_argument("--check-demos", action="store_true")
    parser.add_argument("--guide-url", type=guide_permission, default=os.getenv("HOWD_TUTOR_URL") or None, help="Optional Render guide service URL")
    args = parser.parse_args()
    if args.check_demos:
        check_demos(ROOT / "web/public/lessons")
        if os.getenv("VERCEL_ENV") == "production" and not args.guide_url:
            parser.error("Set HOWD_TUTOR_URL before publishing the hosted extension")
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
