"""Read-only public release smoke test. No credentials, capture or inference."""
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

from package_extension import FILES, ROOT, check_demos, guide_permission, index_catalog

SITE = "https://how-d.vercel.app"
GUIDE = "https://howd.onrender.com"


def get(url, first_bytes=False):
    headers = {"Range": "bytes=0-15"} if first_bytes else {}
    with urlopen(Request(url, headers=headers), timeout=100) as response:
        data = response.read()
        if first_bytes and (response.status != 206 or len(data) != 16):
            raise ValueError(f"Range request failed at {url}")
        return data


def same(actual, expected, name):
    if actual != expected:
        raise ValueError(f"Release mismatch: {name}")


def main():
    lessons = ROOT / "web/public/lessons"
    check_demos(lessons)
    health = json.loads(get(GUIDE + "/health"))
    same(health.get("status"), "ok", "health")
    same(health.get("guideApi"), 3, "guide API")
    same(health.get("provider"), "openai", "provider")
    same(health.get("model"), "gpt-6-luna", "configured guide model")
    print("Render OpenAI guide configured for", health["model"])
    home = get(SITE + "/")
    demo = get(SITE + "/demo/")
    if b"howd-chrome.zip" not in home or not all(name in demo for name in (b"gradient.webp", b"inking.webp", b"howd-in-action.webp")):
        raise ValueError("Missing download or demo page")
    for name in ("howd-in-action.mp4", "howd-in-action.webp", "gradient.mp4", "gradient.webp", "inking.mp4", "inking.webp"):
        if name.startswith("howd") and name.encode() not in home:
            raise ValueError(f"Missing walkthrough reference: {name}")
        expected = (ROOT / "web/public" / name).read_bytes()
        same(get(SITE + "/" + name), expected, name)
        if name.endswith(".mp4"):
            same(get(SITE + "/" + name, True), expected[:16], "walkthrough seeking")
    with ZipFile(io.BytesIO(get(SITE + "/howd-chrome.zip"))) as archive:
        same(sorted(archive.namelist()), sorted((*FILES, "catalog.json")), "ZIP contents")
        for name in FILES:
            data = archive.read(name)
            local = (ROOT / "extension" / name).read_bytes()
            if name == "manifest.json":
                manifest = json.loads(local)
                manifest["optional_host_permissions"].append(guide_permission(GUIDE))
                same(json.loads(data), manifest, name)
            else:
                same(data.replace(b"\r\n", b"\n"), local.replace(b"\r\n", b"\n"), name)
        catalog = json.loads((ROOT / "extension/catalog.json").read_bytes())
        catalog.update(index_catalog(lessons))
        same(json.loads(archive.read("catalog.json")), catalog, "Chrome indexes")
    print("Website and Chrome package match")
    base = SITE + "/lessons/"
    items = json.loads((lessons / "catalog.json").read_bytes())
    same(json.loads(get(base + "catalog.json")), items, "demo catalog")
    for item in items:
        path = Path(item["manifest"])
        lesson = json.loads((lessons / path).read_bytes())
        same(json.loads(get(base + path.as_posix())), lesson, item["id"])
        assets = [lesson["media"]["poster"], lesson["media"]["src"]]
        assets.extend(e["thumbnail"] for e in lesson["events"] if e.get("thumbnail"))
        for name in assets:
            asset = path.parent / name
            url = base + asset.as_posix()
            expected = (lessons / asset).read_bytes()
            same(get(url), expected, name)
            if name.endswith(".mp4"):
                same(get(url, True), expected[:16], "seek " + name)
        print(item["id"], "manifest, media, thumbnails and seeking passed")


if __name__ == "__main__":
    main()
