"""Verify the data boundary between full local lessons and the distributable ZIP."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from package_extension import index_catalog


class Packaging(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
