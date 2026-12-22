"""Fixed-canvas art keeps base layers available without burying detail clips."""
from .base import Profile
from ..vision.events import Event


class ArtProfile(Profile):
    def __init__(self, cols=80, rows=45):
        super().__init__()
        self.total_cells = cols * rows

    def describe(self, events: list[Event], duration_ms: int) -> list[dict]:
        result = super().describe(events, duration_ms)
        for record, event in zip(result, events):
            # Broad edits include base layers below the scene-cut threshold.
            broad = event.global_change or len(event.cells) >= 0.15 * self.total_cells
            record["broad"] = broad
            if broad:
                record["label"] = "Large canvas change"
            record["evidenceMs"] = sorted({max(0, event.start_ms - 200),
                                            min(event.end_ms, max(0, duration_ms - 34))})
        return result
