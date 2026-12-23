"""Replay manually annotated excerpts from two CC BY Krita recordings. See docs/field-check.md."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from howd.package import ROOT, build

CASES = [
    ("Speedpainting_timelapse_Krita_2.8.webm", 94, 110, [
        ("Window bars", [.386, .285, .02, .105], [(99, 101)]),
        ("Left margin", [.001, .3, .025, .12], []),
    ]),
    ("Krita_tech_demo_-_Transform_tool.webm", 72, 86, [
        ("Raised forearm", [.45, .36, .08, .18], [(76, 79), (81, 83), (84, 86)]),
        ("Left margin", [.001, .3, .025, .12], []),
    ]),
]


def main():
    for filename, start, end, annotations in CASES:
        with TemporaryDirectory(dir=ROOT / ".cache") as folder:
            work = Path(folder)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", str(start),
                            "-i", str(ROOT / ".cache" / filename), "-t", str(end-start),
                            "-an", "-c:v", "libx264", "-preset", "veryfast", str(work / "field.mp4")],
                           check=True)
            (work / "field.json").write_text('{"category":"art"}')
            path = build("field", configs=work, recordings=work, lessons=work / "lessons", unreviewed=True)
            data = {"lesson": json.loads(path.read_bytes()),
                    "targets": [{"box": box} for _, box, _ in annotations]}
            rows = json.loads(subprocess.check_output(
                ["node", str(ROOT / "scripts/query.mjs")], input=json.dumps(data).encode()))
            for (name, _, labels), row in zip(annotations, rows, strict=True):
                found = [(start+a/1000, start+b/1000) for a, b in row["direct"]]
                hits = sum(any(a < y and x < b for a, b in found) for x, y in labels)
                extras = sum(not any(a < y and x < b for x, y in labels) for a, b in found)
                print(filename, name, f"{hits}/{len(labels)} stages, {extras} unmatched", found, flush=True)


if __name__ == "__main__":
    main()
