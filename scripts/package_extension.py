"""Package the explicit production file list. No recordings or test grants."""
import json
import shutil
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
FILES = ("manifest.json", "action.js", "index.mjs", "source.mjs",
         "studio.css", "studio.html", "studio.mjs")


def main():
    source = ROOT / "extension"
    archive = ROOT / "dist/howd-chrome.zip"
    archive.parent.mkdir(exist_ok=True)
    with ZipFile(archive, "w", ZIP_DEFLATED) as package:
        for name in FILES:
            package.write(source / name, name)
    with ZipFile(archive) as package:
        manifest = json.loads(package.read("manifest.json"))
        assert package.testzip() is None
        assert set(package.namelist()) == set(FILES)
        assert set(manifest["permissions"]) == {"activeTab", "scripting", "tabCapture"}
        assert not manifest.get("host_permissions")
    if "--web" in sys.argv:
        shutil.copyfile(archive, ROOT / "web/public/howd-chrome.zip")
    print(archive)


if __name__ == "__main__":
    main()
