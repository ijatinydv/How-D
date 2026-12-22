"""Validate suggested descriptions against the exact supplied evidence."""
from collections import Counter

from pydantic import BaseModel, ConfigDict, Field, ValidationError


class Evidence(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    eventId: str
    beforeMs: int
    afterMs: int

    @property
    def frames(self):
        return [self.eventId + "-a", self.eventId + "-b"]


class Suggestion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    eventId: str
    action: str = Field(min_length=1, max_length=160)
    frameIds: list[str]
    candidateIds: list[str]


def validated(evidence: list[Evidence], rows: object) -> dict[str, Suggestion]:
    if not isinstance(rows, list):
        return {}
    by_id = {e.eventId: e for e in evidence}
    counts = Counter(row["eventId"] for row in rows
                     if isinstance(row, dict) and isinstance(row.get("eventId"), str))
    accepted = {}
    for row in rows:
        try:
            label = Suggestion.model_validate(row)
        except ValidationError:
            continue
        event = by_id.get(label.eventId)
        if not event or counts[label.eventId] != 1 or label.frameIds != event.frames:
            continue
        if label.action.lower().strip(".") == "unknown":
            continue
        if any(k not in by_id or by_id[k].afterMs > event.beforeMs for k in label.candidateIds):
            continue
        accepted[label.eventId] = label
    return accepted
