"""Sequential full-recording analysis. No audio, normalized MP4 or frame archive."""
import json
from pathlib import Path
import subprocess
from threading import Timer

import cv2
import numpy as np

MAX_BYTES = 1024**3
MAX_SECONDS = 1800
MAX_INDEX = 4 * 1024**2
MAX_CELLS = 600_000
PROFILES = ("screen", "paper")
VERSION = "v1"
SIZE = 480 * 270 * 3


def validate_index(data):
    if not isinstance(data, dict) or set(data) != {"durationMs", "canvas", "events"}:
        raise ValueError("Expected timing, canvas and events only")
    duration = data["durationMs"]
    events = data["events"]
    if (type(duration) is not int or not 0 < duration <= MAX_SECONDS * 1000
            or data["canvas"] != [0, 0, 1, 1] or not isinstance(events, list)
            or len(events) > MAX_SECONDS * 5):
        raise ValueError("Invalid index bounds")
    last = total = 0
    for event in events:
        if not isinstance(event, list) or len(event) != 3:
            raise ValueError("Invalid event")
        start, end, cells = event
        if (type(start) is not int or type(end) is not int or not last <= start < end <= duration
                or not isinstance(cells, list) or not 1 <= len(cells) <= 3600
                or any(type(c) is not int or not 0 <= c < 3600 for c in cells)):
            raise ValueError("Invalid timing or grid cell")
        last = start
        total += len(cells)
        if total > MAX_CELLS:
            raise ValueError("Index too dense. Use a shorter excerpt")


def _probe(path):
    if not 0 < path.stat().st_size <= MAX_BYTES:
        raise ValueError("Expected up to 1 GiB")
    output = subprocess.check_output([
        "ffprobe", "-v", "error", "-protocol_whitelist", "file", "-select_streams", "v",
        "-show_entries", "stream=width,height:format=duration,format_name", "-of", "json",
        str(path)], timeout=20, stderr=subprocess.DEVNULL)
    info = json.loads(output)
    video, = info["streams"]
    duration = round(float(info["format"]["duration"]) * 1000)
    if not (set(info["format"]["format_name"].split(",")) & {"mp4", "webm"}
            and 0 < video["width"] * video["height"] <= 3840*2160
            and 0 < duration <= MAX_SECONDS*1000):
        raise ValueError("Expected MP4 or WebM up to 30 minutes and 4K")
    return duration


def _frames(path, duration):
    command = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file",
               "-threads", "2", "-i", str(path), "-map", "0:v:0", "-an", "-filter_threads", "1",
               "-vf", "setpts=PTS-STARTPTS,fps=5,scale=480:270:flags=area",
               "-pix_fmt", "bgr24", "-f", "rawvideo", "pipe:1"]
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
        timer = Timer(900, process.kill)
        timer.start()
        try:
            count = 0
            while raw := process.stdout.read(SIZE):
                if len(raw) != SIZE or count >= MAX_SECONDS*5:
                    raise ValueError("Unexpected frame size or count")
                count += 1
                yield np.frombuffer(raw, np.uint8).reshape(270, 480, 3)
            if process.wait() or not count or abs(count*200-duration) > 1000:
                raise ValueError("Incomplete stream")
        finally:
            timer.cancel()
            if process.poll() is None:
                process.kill()


def _paper(frame, reference):
    # Correct small translations against fixed marks. Reject weak estimates.
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY).astype(np.float32)
    (dx, dy), confidence = cv2.phaseCorrelate(reference, gray)
    if confidence > .25 and max(abs(dx), abs(dy)) <= 8:
        shift = np.float32([[1, 0, -round(dx)], [0, 1, -round(dy)]])
        frame = cv2.warpAffine(frame, shift, (480, 270), borderMode=cv2.BORDER_REPLICATE)
    # Prefer neutral graphite to saturated occluders. This is not hand recognition.
    saturation = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)[:, :, 1]
    return frame, saturation < 70


def detect_stream(frames, profile):
    if profile not in PROFILES:
        raise ValueError("Unknown analysis profile")
    frames = iter(frames)
    first = next(frames)
    base = first.copy()
    previous = first
    paper = profile == "paper"
    if paper:
        reference = cv2.cvtColor(first, cv2.COLOR_BGR2GRAY).astype(np.float32)
    hold = 5 if paper else 3
    streak = np.zeros((270, 480), np.uint8)
    threshold = (24,)*3 if paper else (16,)*3
    total = 0
    for i, frame in enumerate(frames, 1):
        if paper:
            frame, eligible = _paper(frame, reference)
        changed = cv2.inRange(cv2.absdiff(frame, base), (0,)*3, threshold) == 0
        still = cv2.inRange(cv2.absdiff(frame, previous), (0,)*3, (16,)*3) != 0
        if paper:
            changed &= eligible
        streak[~still | ~changed] = 0
        streak[changed] += 1
        previous = frame
        committed = streak >= hold
        if not committed.any():
            continue
        streak[committed] = 0
        cv2.copyTo(frame, committed.astype(np.uint8), base)
        counts = cv2.resize(committed.astype(np.float32), (80, 45), interpolation=cv2.INTER_AREA)
        cells = np.flatnonzero(counts >= 2/36).tolist()
        if not cells or len(cells) > 1800:
            continue
        total += len(cells)
        if total > MAX_CELLS:
            raise ValueError("Index too dense. Use a shorter excerpt")
        start = (i-hold+1)*200
        yield [start, start+200, cells]


def analyze(source: Path, profile: str):
    duration = _probe(source)
    frames = _frames(source, duration)
    try:
        events = list(detect_stream(frames, profile))
    finally:
        frames.close()
    result = {"durationMs": duration, "canvas": [0, 0, 1, 1], "events": events}
    validate_index(result)
    return result
