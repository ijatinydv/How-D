"""Deterministic labels and explicit, recording-specific review decisions."""
import hashlib
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ..vision.events import Event


class Profile:
    def __init__(self, kind: str = "edit"):
        self.kind = kind

    def describe(self, events: list[Event], duration_ms: int) -> list[dict]:
        return [{"id": f"e{i}", "startMs": event.start_ms,
                 "endMs": event.end_ms, "cells": list(event.cells),
                 "kind": self.kind, "label": "Visible canvas change",
                 "origin": "rule", "reviewed": False,
                 "evidenceMs": [event.start_ms], "links": []}
                for i, event in enumerate(events, 1)]


class Edit(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    startMs: int
    origin: Literal["model", "author"]
    label: str = Field(min_length=1, max_length=160)


class Removal(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    startMs: int
    reason: str = Field(min_length=1)


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    sourceSha256: str
    model: str | None = None
    edits: dict[str, Edit]
    removals: dict[str, Removal] = Field(default_factory=dict)


def apply_review(events: list[dict], source: Path, data: dict) -> list[dict]:
    review = Review.model_validate(data)
    with source.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != review.sourceSha256:
            raise ValueError("Review belongs to a different recording. Build with --unreviewed.")
    times = {event["id"]: event["startMs"] for event in events}
    if review.edits.keys() & review.removals.keys():
        raise ValueError("Conflicting event decisions")
    for key, decision in {**review.edits, **review.removals}.items():
        if times.get(key) != decision.startMs:
            raise ValueError(f"Missing or moved event {key}. Build with --unreviewed.")
    output = []
    for event in events:
        key = event["id"]
        if key in review.removals:
            continue
        edit = review.edits.get(key)
        if edit:
            event = dict(event, label=edit.label, origin=edit.origin, reviewed=True)
        output.append(event)
    return output
