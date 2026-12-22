"""Build and validate portable, locally served lesson packages."""

from __future__ import annotations

import hashlib
import re
import json
import os
from pathlib import Path
import shutil
import tempfile
from uuid import uuid4

import cv2
from .categories.art import ArtProfile
from .categories.ui import DesignProfile
from .categories.math_board import BoardProfile, write_ink
from .categories.base import apply_review
from .contracts import Lesson, check_rect
from .ingest import normalize, samples
from .vision.changes import detect
from .vision.events import group_changes


ROOT = Path(__file__).resolve().parents[3]
RECORDINGS = ROOT / "fixtures/recordings"
CONFIGS = ROOT / "fixtures/configs"
LESSONS = ROOT / "web/public/lessons"


def _json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json(path: Path, value: object) -> None:
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _canvas_samples(video: Path, rect: tuple[float, float, float, float]):
    for time_ms, frame in samples(video):
        height, width = frame.shape[:2]
        x, y, w, h = rect
        left, top = round(x * width), round(y * height)
        right, bottom = round((x + w) * width), round((y + h) * height)
        crop = frame[top:bottom, left:right]
        if crop.size == 0:
            raise ValueError("canvas has no pixels")
        yield time_ms, cv2.resize(crop, (480, 270), interpolation=cv2.INTER_AREA), frame


def validate(manifest: Path) -> Lesson:
    """Validate the contract and assets referenced by a manifest."""
    manifest = Path(manifest)
    lesson = Lesson.model_validate_json(manifest.read_text(encoding="utf-8"))
    for asset in [lesson.media.src, lesson.media.poster, *(e.thumbnail for e in lesson.events if e.thumbnail)]:
        if not (manifest.parent / asset).is_file():
            raise ValueError(f"Missing package asset: {asset}")
    return lesson


def inspect(manifest: Path) -> dict:
    lesson = validate(manifest)
    return {"id": lesson.id, "category": lesson.category,
            "durationMs": lesson.media.durationMs, "events": len(lesson.events),
            "manifest": str(Path(manifest))}


def youtube_mapping(config: dict, source: Path, others: list[dict]) -> dict[str, str]:
    if "youtube" not in config:
        return {}
    mapping = config["youtube"]
    video_id = mapping.get("id") if isinstance(mapping, dict) else None
    if not isinstance(video_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        raise ValueError("Invalid YouTube video ID")
    if any(item.get("youtubeId") == video_id for item in others):
        raise ValueError("Duplicate YouTube video ID")
    with source.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != mapping.get("sourceSha256"):
            raise ValueError("Recheck the YouTube mapping against this source")
    return {"youtubeId": video_id}


def build(lesson_id: str, *, recordings: Path = RECORDINGS,
          configs: Path = CONFIGS, lessons: Path = LESSONS,
          unreviewed: bool = False) -> Path:
    """Stage a complete build and make it visible by replacing catalog last."""
    if not lesson_id or any(c not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-" for c in lesson_id):
        raise ValueError("id must use letters, digits, underscore or hyphen")
    recordings, configs, lessons = Path(recordings), Path(configs), Path(lessons)
    source = recordings / f"{lesson_id}.mp4"
    config = _json(configs / f"{lesson_id}.json")
    category = config["category"]
    canvas = tuple(config.get("canvas", [0, 0, 1, 1]))
    check_rect(canvas)
    if "panel" in config:
        check_rect(tuple(config["panel"]))
    title = config.get("title", lesson_id)
    if not isinstance(title, str) or not title:
        raise ValueError("title must be a nonempty string")
    lessons.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".howd-build-", dir=lessons))
    final = lessons / lesson_id / uuid4().hex[:12]
    try:
        info = normalize(source, staging / "source.mp4")
        final_frame = None
        def frames():
            nonlocal final_frame
            for time_ms, crop, frame in _canvas_samples(staging / "source.mp4", canvas):
                final_frame = frame
                yield time_ms, crop
        changes = detect(frames(), cols=80, rows=45)
        if final_frame is None or not cv2.imwrite(str(staging / "poster.webp"), final_frame):
            raise ValueError("Unable to write poster")
        grouped = group_changes(changes, cols=80, duration_ms=info.duration_ms)
        if category == "ui":
            controls = []
            if "panel" in config:
                panel = tuple(config["panel"])
                panel_frames = ((ms, crop) for ms, crop, _ in
                                _canvas_samples(staging / "source.mp4", panel))
                # A narrow panel is upscaled. Suppress amplified codec speckle.
                controls = group_changes(detect(panel_frames, noise_floor=30),
                                         duration_ms=info.duration_ms)
            profile = DesignProfile(controls)
        elif category == "math_board":
            profile = BoardProfile(config.get("blocks"), config.get("operationBands", []), canvas)
        else:
            profile = ArtProfile()
        events = profile.describe(grouped, info.duration_ms)
        review = configs.parent / "overrides" / f"{lesson_id}.json"
        if review.is_file() and not unreviewed:
            events = apply_review(events, source, _json(review))
        if category == "math_board":
            write_ink(staging, events)
        document = {"version": 1, "id": lesson_id, "category": category,
                    "media": {"src": "source.mp4", "poster": "poster.webp",
                              "width": info.width, "height": info.height,
                              "durationMs": info.duration_ms},
                    "canvas": list(canvas), "grid": {"cols": 80, "rows": 45},
                    "events": events}
        _write_json(staging / "lesson.json", document)
        validate(staging / "lesson.json")
        catalog_path = lessons / "catalog.json"
        catalog = _json(catalog_path) if catalog_path.exists() else []
        if not isinstance(catalog, list):
            raise ValueError("catalog must be an array")
        entry = {"id": lesson_id, "title": title,
                 "manifest": f"{lesson_id}/{final.name}/lesson.json"}
        catalog = [item for item in catalog if item.get("id") != lesson_id]
        entry.update(youtube_mapping(config, source, catalog))
        catalog.append(entry)
        final.parent.mkdir(parents=True, exist_ok=True)
        os.replace(staging, final)
        staging = None
        temporary_catalog = lessons / f".catalog-{uuid4().hex}.json"
        try:
            _write_json(temporary_catalog, catalog)
            os.replace(temporary_catalog, catalog_path)
        finally:
            temporary_catalog.unlink(missing_ok=True)
        return final / "lesson.json"
    finally:
        if staging is not None:
            shutil.rmtree(staging)
