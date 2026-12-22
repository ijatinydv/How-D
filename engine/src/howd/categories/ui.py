"""Associate design-canvas activity with candidate property-panel actions."""
from .base import Profile, merge_bands
from ..vision.events import Event


def _corner_extent(cells, fills, cols):
    # An edit at all four corners of a previously filled rectangle changes
    # the component as a whole, including its unchanged center.
    for fill in reversed(fills):
        if cells <= fill and {min(fill), max(fill), min(fill)//cols*cols + max(fill)%cols,
                              max(fill)//cols*cols + min(fill)%cols} <= cells:
            return fill
    return cells


class DesignProfile(Profile):
    def __init__(self, controls: list[Event], cols=80):
        super().__init__()
        self.controls = controls
        self.cols = cols

    def describe(self, events, duration_ms):
        controls = Profile("control").describe(merge_bands(self.controls, self.cols), duration_ms)
        for i, row in enumerate(controls, 1):
            row.update(id=f"p{i}", cells=[], label="Property panel change")

        edits = super().describe(merge_bands(events, self.cols), duration_ms)
        fills = []
        for row in edits:
            cells = set(row["cells"])
            xs = [c % self.cols for c in cells]
            width = max(xs) - min(xs) + 1
            height = max(cells)//self.cols - min(cells)//self.cols + 1
            if width >= 3 and height >= 3 and width * height == len(cells):
                fills.append(cells)
            else:
                row["cells"] = sorted(_corner_extent(cells, fills, self.cols))
            row["links"] = [
                {"targetId": p["id"], "relation": "possible_context",
                 "origin": "rule", "evidenceMs": p["startMs"]}
                for p in controls if 0 < row["startMs"] - p["startMs"] <= 4000
            ]
        return sorted(edits + controls, key=lambda item: item["startMs"])
