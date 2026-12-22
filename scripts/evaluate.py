"""Benchmark the web index on the three annotated demo recordings (Node 24)."""

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from howd.metrics import Score, score
from howd.package import ROOT, build


def query(manifest, targets):
    data = {"lesson": json.loads(manifest.read_text(encoding="utf8")), "targets": targets}
    return json.loads(subprocess.check_output(
        ["node", str(ROOT / "scripts/query.mjs")], input=json.dumps(data).encode()
    ))


def report(name, field, predictions, targets):
    rows = []
    blanks = false = 0
    for pred, target in zip(predictions, targets, strict=True):
        actual = target["contextMs" if field == "context" else "directMs"]
        found = pred[field]
        if not target["directMs"]:
            blanks += 1
            false += bool(found)
        else:
            rows.append(score(found, actual))
        missed = [i for i in actual if score(found, [i]).recall != 1]
        extra = [i for i in found if score([i], actual).precision != 1]
        if missed or extra:
            print(name, target["target"], "missed/partial", missed, "extra/partial", extra)
    total = Score(*map(sum, zip(*rows)))
    print(name, len(rows), total, "P", total.precision, "R", total.recall,
          "blank FP", false, "/", blanks)


def main():
    cache = ROOT / ".cache"
    cache.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=cache) as directory:
        for lesson in ("portrait", "button", "equation"):
            print(lesson, flush=True)
            targets = json.loads((ROOT / f"fixtures/annotations/{lesson}.json").read_text(encoding="utf8"))
            raw = query(build(lesson, lessons=Path(directory), unreviewed=True), targets)
            reviewed = query(build(lesson, lessons=Path(directory)), targets)
            report("raw", "all", raw, targets)
            # Label suggestions cannot alter detections. No live model is invoked.
            report("assisted (label-only projection)", "all", raw, targets)
            report("reviewed", "all", reviewed, targets)
            report("default", "direct", reviewed, targets)
            report("context", "context", reviewed, targets)


if __name__ == "__main__":
    main()
