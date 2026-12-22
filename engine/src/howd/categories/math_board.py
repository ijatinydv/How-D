"""Fixed board regions isolate independent derivations. No inferred OCR."""
from dataclasses import replace
from pathlib import Path

import cv2

from .base import Profile, merge_bands
from ..contracts import check_rect


class BoardProfile(Profile):
    def __init__(self, blocks=None, operation_bands=(), canvas=(0, 0, 1, 1), cols=80, rows=45):
        super().__init__("board_step")
        self.canvas, self.cols, self.rows = canvas, cols, rows
        self.blocks = [(0, 0, 1, 1)] if blocks is None else blocks
        if not self.blocks:
            raise ValueError("Declare at least one derivation block")
        for i, block in enumerate(self.blocks):
            check_rect(tuple(block))
            x, y, w, h = block
            for u, v, a, b in self.blocks[:i]:
                if x < u+a and u < x+w and y < v+b and v < y+h:
                    raise ValueError("Derivation blocks must not overlap")
        if any(not 0 <= start < end <= 1 for start, end in operation_bands):
            raise ValueError("Invalid operation band")
        self.bands = operation_bands

    def describe(self, events, duration_ms):
        pieces = []
        for index, (x, y, w, h) in enumerate(self.blocks):
            within = []
            for event in events:
                cells = tuple(c for c in event.cells
                              if x <= (c % self.cols + .5)/self.cols < x+w
                              and y <= (c // self.cols + .5)/self.rows < y+h)
                if cells:
                    within.append(replace(event, cells=cells))
            pieces.extend((index, event) for event in merge_bands(within, self.cols))
        pieces.sort(key=lambda pair: pair[1].start_ms)
        records = super().describe([e for _, e in pieces], duration_ms)
        prior = {}
        for record, (index, event) in zip(records, pieces):
            x, y, w, h = self.blocks[index]
            xs = [cell % self.cols for cell in event.cells]
            top, bottom = min(event.cells)//self.cols, max(event.cells)//self.cols
            center = (top + bottom + 1) / (2*self.rows)
            left = max(x, (min(xs)-1)/self.cols)
            right = min(x+w, (max(xs)+2)/self.cols)
            upper = max(y, (top-1)/self.rows)
            lower = min(y+h, (bottom+2)/self.rows)
            cx, cy, cw, ch = self.canvas
            record.update(label="Recorded notation",
                          boardRole="operation" if any(a <= center < b for a,b in self.bands) else "equation",
                          crop=[cx+cw*left, cy+ch*upper, cw*(right-left), ch*(lower-upper)],
                          evidenceMs=sorted({event.start_ms, min(event.end_ms, duration_ms-1)}))
            # Only the closest earlier row above this one in the same block.
            candidates = [r for row, r in prior.setdefault(index, [])
                          if row < top and r["startMs"] < event.start_ms]
            if candidates:
                previous = max(candidates, key=lambda r: (max(r["cells"])//self.cols, r["startMs"]))
                record["links"] = [{"targetId": previous["id"], "relation": "possible_context",
                                    "origin": "rule", "evidenceMs": previous["startMs"]}]
            prior[index].append((bottom, record))
        return records


def write_ink(directory: Path, records: list[dict]):
    """Keep a source crop even when a transcription is unavailable."""
    video = cv2.VideoCapture(str(directory / "source.mp4"))
    try:
        for record in records:
            t = record["evidenceMs"][-1]
            video.set(cv2.CAP_PROP_POS_FRAMES, t * 30 // 1000)
            ok, frame = video.read()
            if not ok:
                raise ValueError(f"Missing board evidence at {t}ms")
            x, y, w, h = record["crop"]
            height, width = frame.shape[:2]
            patch = frame[round(y*height):round((y+h)*height), round(x*width):round((x+w)*width)]
            record["thumbnail"] = f"ink-{record['id']}.webp"
            if not cv2.imwrite(str(directory / record["thumbnail"]), patch):
                raise ValueError("Could not write ink crop")
    finally:
        video.release()
