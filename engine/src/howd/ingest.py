"""Bounded local video normalization and five-hertz frame sampling."""

from dataclasses import dataclass
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
from typing import Iterator

import cv2
import numpy as np


MAX_BYTES = 200 * 1024 * 1024
MAX_SECONDS = 120
MAX_WIDTH = 1280
MAX_HEIGHT = 720


class IngestError(ValueError):
    """A media file cannot be used by the ingest pipeline."""


@dataclass(frozen=True)
class MediaInfo:
    width: int
    height: int
    duration_ms: int


def _run(command: list[str], timeout: int) -> subprocess.CompletedProcess[bytes]:
    try:
        return subprocess.run(command, capture_output=True, timeout=timeout, check=False)
    except FileNotFoundError as exc:
        raise IngestError(f"Required media tool not found: {command[0]}") from exc
    except subprocess.TimeoutExpired as exc:
        raise IngestError(f"Media tool timed out: {command[0]}") from exc


def _probe(path: Path) -> tuple[MediaInfo, dict]:
    if not path.is_file():
        raise IngestError(f"Media file not found: {path}")
    if path.stat().st_size > MAX_BYTES:
        raise IngestError("Media exceeds 200 MB limit")
    result = _run([
        "ffprobe", "-v", "error", "-show_format", "-show_streams",
        "-of", "json", str(path),
    ], 20)
    if result.returncode:
        raise IngestError("Unable to probe video; file may be corrupt or unsupported")
    try:
        data = json.loads(result.stdout)
        streams = data["streams"]
        videos = [stream for stream in streams if stream.get("codec_type") == "video"]
        if len(videos) != 1:
            raise IngestError("Expected exactly one video stream")
        video = videos[0]
        width, height = int(video["width"]), int(video["height"])
        duration = float(data.get("format", {}).get("duration") or video["duration"])
        if not math.isfinite(duration) or duration <= 0:
            raise IngestError("Video has no valid duration")
        if duration > MAX_SECONDS + 0.001:
            raise IngestError("Video exceeds 120 seconds limit")
        if width <= 0 or height <= 0:
            raise IngestError("Video has invalid dimensions")
        if width * height > 3840 * 2160:
            raise IngestError("Video resolution exceeds 3840x2160 limit")
        rotation = int(video.get("tags", {}).get("rotate", 0))
        for side in video.get("side_data_list", []):
            if "rotation" in side:
                rotation = int(side["rotation"])
        if rotation % 90:
            raise IngestError("Unsupported video rotation")
        return MediaInfo(width, height, round(duration * 1000)), data
    except (KeyError, TypeError, ValueError, OverflowError) as exc:
        if isinstance(exc, IngestError):
            raise
        raise IngestError("Unable to probe video metadata") from exc


def normalize(source: Path, output: Path) -> MediaInfo:
    """Produce a zero-based, 30 fps H.264 MP4 and return its measured metadata."""
    source, output = Path(source), Path(output)
    info, data = _probe(source)
    if source.resolve() == output.resolve():
        raise IngestError("Source and output paths must differ")
    output.parent.mkdir(parents=True, exist_ok=True)
    has_audio = any(s.get("codec_type") == "audio" for s in data["streams"])
    fd, temporary = tempfile.mkstemp(suffix=".mp4", prefix=".howd-", dir=output.parent)
    os.close(fd)
    try:
        command = [
            "ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(source),
            "-map", "0:v:0", "-map", "0:a:0?",
            "-vf", "setpts=PTS-STARTPTS,fps=30,scale=w=trunc(iw*min(1\\,min(1280/iw\\,720/ih))/2)*2:h=trunc(ih*min(1\\,min(1280/iw\\,720/ih))/2)*2:flags=lanczos,setsar=1",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "30",
            "-keyint_min", "30", "-sc_threshold", "0", "-movflags", "+faststart",
        ]
        if has_audio:
            command += ["-af", "aresample=async=1:first_pts=0", "-c:a", "aac"]
        else:
            command += ["-an"]
        command += ["-t", str(info.duration_ms / 1000), temporary]
        result = _run(command, 180)
        if result.returncode:
            reason = result.stderr.decode(errors="replace").strip().splitlines()
            raise IngestError(f"FFmpeg normalization failed: {reason[-1] if reason else 'unknown error'}")
        normalized, _ = _probe(Path(temporary))
        if normalized.width > MAX_WIDTH or normalized.height > MAX_HEIGHT:
            raise IngestError("Normalized video exceeds 1280x720")
        os.replace(temporary, output)
        return normalized
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def samples(path: Path) -> Iterator[tuple[int, np.ndarray]]:
    """Yield every sixth decoded frame as (normalized milliseconds, BGR image)."""
    info, _ = _probe(Path(path))
    if info.width > MAX_WIDTH or info.height > MAX_HEIGHT:
        raise IngestError("Sample input exceeds 1280x720")
    capture = cv2.VideoCapture(str(path))
    if not capture.isOpened():
        raise IngestError("Unable to decode normalized video")
    try:
        if abs(capture.get(cv2.CAP_PROP_FPS) - 30) > 0.01:
            raise IngestError("Sample input must be normalized to 30 fps")
        count = 0
        while count < MAX_SECONDS * 30:
            ok, frame = capture.read()
            if not ok:
                break
            if count % 6 == 0:
                yield count * 1000 // 30, frame
            count += 1
        if count == 0:
            raise IngestError("Unable to decode video frames")
        if count + 1 < round(info.duration_ms * 30 / 1000):
            raise IngestError("Video ended before its declared duration; file may be corrupt")
        if count >= MAX_SECONDS * 30 and capture.read()[0]:
            raise IngestError("Video exceeds 120 seconds limit")
    finally:
        capture.release()
