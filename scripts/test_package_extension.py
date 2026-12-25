"""Verify the data boundary between full local lessons and the distributable ZIP."""
import json
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from package_extension import FILES, ROOT, check_demos, guide_permission, index_catalog, main as package_main


class Packaging(unittest.TestCase):
    def test_demo_preflight_requires_catalog_and_all_referenced_assets(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            with self.assertRaises(FileNotFoundError):
                check_demos(root)
            catalog = []
            for name in ("portrait", "button", "equation"):
                catalog.append(dict(id=name, manifest=name + ".json"))
                lesson = dict(id=name, media=dict(src="video", poster="poster"),
                              events=[dict(thumbnail="ink")])
                (root / (name + ".json")).write_text(json.dumps(lesson))
            (root / "catalog.json").write_text(json.dumps(catalog))
            for name in ("video", "poster", "ink"):
                with self.assertRaisesRegex(ValueError, name):
                    check_demos(root)
                (root / name).write_bytes(b"fixture")
            check_demos(root)
            (root / "catalog.json").write_text(json.dumps(catalog[:-1]))
            with self.assertRaisesRegex(ValueError, "equation"):
                check_demos(root)

    def test_guide_permission_is_one_origin(self):
        self.assertEqual(guide_permission("https://howd-test.onrender.com/"),
                         "https://howd-test.onrender.com/*")
        for url in ("http://howd.onrender.com", "https://*.onrender.com",
                    "https://howd.onrender.com/path", "https://howd.onrender.com.example.org"):
            with self.assertRaises(ValueError):
                guide_permission(url)

    def test_only_mapped_edit_geometry_leaves_the_lesson(self):
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            catalog = folder / "catalog.json"
            mapped = {"id": "art", "youtubeId": "TestIndex01", "manifest": "lesson.json"}
            catalog.write_text(json.dumps([{"id": "private"}, mapped]))
            (folder / mapped["manifest"]).write_text(json.dumps({
                "id": "art", "media": {"durationMs": 8000, "src": "private.mp4"},
                "canvas": [0, 0, 1, 1], "grid": {"cols": 80, "rows": 45},
                "events": [{"cells": []}, {"label": "private", "cells": [23], "startMs": 4, "endMs": 50}],
            }))
            self.assertEqual(index_catalog(folder), {
                "TestIndex01": {"durationMs": 8000, "canvas": [0, 0, 1, 1],
                                "events": [[4, 50, [23]]]}
            })
            catalog.write_text(json.dumps([mapped, mapped]))
            with self.assertRaises(ValueError):
                index_catalog(folder)

    def test_hosted_zip_has_current_tutor_and_no_guide_code(self):
        previous = os.environ.get("HOWD_TUTOR_URL")
        argv = sys.argv
        os.environ["HOWD_TUTOR_URL"] = "https://howd.onrender.com"
        sys.argv = ["package_extension.py"]
        try:
            package_main()
        finally:
            sys.argv = argv
            if previous is None:
                os.environ.pop("HOWD_TUTOR_URL", None)
            else:
                os.environ["HOWD_TUTOR_URL"] = previous
        with ZipFile(ROOT / "dist/howd-chrome.zip") as archive:
            tutor = archive.read("tutor.mjs").decode()
            studio = archive.read("studio.html").decode()
            manifest = json.loads(archive.read("manifest.json"))
            self.assertNotIn("Authorization", tutor)
            self.assertNotIn("guideToken", studio)
            self.assertNotIn("hostedAccess", studio)
            self.assertEqual(manifest["optional_host_permissions"],
                             ["http://127.0.0.1/*", "https://howd.onrender.com/*"])
            self.assertFalse(manifest.get("host_permissions"))
            self.assertEqual(archive.read("tutor.mjs").replace(b"\r\n", b"\n"),
                             (ROOT / "extension/tutor.mjs").read_bytes().replace(b"\r\n", b"\n"))
            self.assertEqual(set(archive.namelist()), set(FILES) | {"catalog.json"})


if __name__ == "__main__":
    unittest.main()
