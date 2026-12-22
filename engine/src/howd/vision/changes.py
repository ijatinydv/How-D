"""Stable pixel changes on a fixed, cropped canvas."""

from dataclasses import dataclass
from typing import Iterable
from collections import deque

import numpy as np


@dataclass(frozen=True)
class Change:
    start_ms: int
    end_ms: int
    cells: tuple[int, ...]
    global_change: bool = False
    uncertain: bool = False


def detect(
    samples: Iterable[tuple[int, np.ndarray]],
    cols: int = 80,
    rows: int = 45,
    *,
    noise_floor: float = 12,
    min_pixels_per_cell: int = 3,
) -> list[Change]:
    """Detect persistent changes; timestamps are half-open sample intervals.

    A final sample's interval uses the median sample cadence because no video
    duration is available at this layer. The caller can clamp grouped events.
    """
    if cols <= 0 or rows <= 0 or min_pixels_per_cell <= 0:
        raise ValueError("grid dimensions and cell threshold must be positive")
    source = iter(samples)
    first = next(source, None)
    if first is None:
        return []
    before = deque([first], maxlen=3)
    after = deque()
    shape = first[1].shape
    if len(shape) != 3 or shape[2] != 3:
        raise ValueError("samples must have equal-sized BGR frames")
    previous_time = first[0]

    def read_one():
        nonlocal previous_time
        item = next(source, None)
        if item is not None:
            if item[0] <= previous_time:
                raise ValueError("sample timestamps must strictly increase")
            if item[1].shape != shape:
                raise ValueError("samples must have equal-sized BGR frames")
            previous_time = item[0]
        return item

    for _ in range(3):
        item = read_one()
        if item is None:
            break
        after.append(item)
    if not after:
        return []
    height, width = shape[:2]
    cell_y = np.minimum(np.arange(height) * rows // height, rows - 1)
    cell_x = np.minimum(np.arange(width) * cols // width, cols - 1)
    cell_ids = cell_y[:, None] * cols + cell_x[None, :]
    output: list[Change] = []
    threshold = max(float(noise_floor), 12.0)
    while after:
        old_time, old_frame = before[-1]
        start_ms, new_frame = after[0]
        old_image = np.median([frame for _, frame in before], axis=0)
        after_frames = [frame for _, frame in after]
        new_image = np.median(after_frames, axis=0)
        difference = np.max(np.abs(new_image - old_image), axis=2) > threshold
        # The boundary must actually cross from the old state to the new one.
        old_match = np.max(np.abs(old_frame.astype(float) - old_image), axis=2) <= threshold
        new_match = np.max(np.abs(new_frame.astype(float) - new_image), axis=2) <= threshold
        mask = difference & old_match & new_match
        following = after_frames[:2]
        if len(following) == 2:
            for frame in following:
                mask &= np.max(np.abs(frame.astype(float) - old_image), axis=2) > threshold
        if np.any(mask):
            counts = np.bincount(cell_ids[mask], minlength=cols * rows)
            cells = tuple(np.flatnonzero(counts >= min_pixels_per_cell).tolist())
            if cells:
                output.append(Change(
                    start_ms, after[1][0] if len(after) > 1 else start_ms + (start_ms - old_time),
                    cells, bool(np.count_nonzero(mask) > 0.6 * height * width),
                    len(following) < 2,
                ))
        before.append(after.popleft())
        item = read_one()
        if item is not None:
            after.append(item)
    return output
