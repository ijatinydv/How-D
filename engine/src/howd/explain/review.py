"""Local suggestion report. Never publish unreviewed output with the package."""
from pathlib import Path
import json

from ..package import ROOT, validate
from .evidence import batches
from .provider import Settings, suggest


def review(manifest: Path, max_calls: int):
    lesson = validate(manifest)
    if not lesson.id.isascii() or not lesson.id.replace("-", "_").isidentifier():
        raise ValueError("Invalid review identifier")
    if lesson.category != "art":
        raise ValueError("Only art lessons currently have a review prompt")
    settings = Settings.load(ROOT / ".env")
    directory = ROOT / ".cache/howd/review"
    directory.mkdir(parents=True, exist_ok=True)
    report = suggest(batches(manifest.parent / lesson.media.src, lesson), settings,
                     directory / "responses", max_calls=max_calls)
    summary = {"lesson": lesson.id, "model": settings.model, "calls": report.calls,
               "notices": report.notices, "accepted": len(report.labels)}
    if report.labels:
        data = dict(summary, suggestions=[dict(**label.model_dump(), startMs=event.startMs)
                    for event in lesson.events if (label := report.labels.get(event.id))])
        output = directory / f"{lesson.id}-{manifest.parent.name}.json"
        output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
        summary["report"] = str(output)
    return summary
