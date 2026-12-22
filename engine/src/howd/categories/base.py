"""Deterministic labels and explicit, recording-specific review decisions."""
import hashlib
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ..vision.events import Event


def merge_bands(events: list[Event], cols: int) -> list[Event]:
    """Merge simultaneous fragments in overlapping rows within one block."""
    grouped = []
    for event in sorted(events, key=lambda e: (e.start_ms, min(e.cells))):
        if (grouped and grouped[-1].start_ms == event.start_ms and
                max(grouped[-1].cells)//cols >= min(event.cells)//cols):
            prev = grouped.pop()
            event = Event(event.start_ms, max(prev.end_ms, event.end_ms),
                          tuple(sorted(set(prev.cells).union(event.cells))),
                          event.global_change or prev.global_change,
                          event.uncertain or prev.uncertain)
        grouped.append(event)
    return grouped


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
    prerequisites: list[str] = Field(default_factory=list)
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
        links = [edge for edge in event["links"] if edge["targetId"] not in review.removals]
        if edit:
            approved = set(edit.prerequisites)
            candidates = {edge["targetId"] for edge in links}
            if not approved <= candidates or not approved <= review.edits.keys():
                raise ValueError(f"Expected a reviewed candidate prerequisite for {key}")
            links = [dict(edge, origin="author", relation="verified_context")
                     if edge["targetId"] in approved else edge for edge in links]
            event = dict(event, label=edit.label, origin=edit.origin, reviewed=True)
        event = dict(event, links=links)
        output.append(event)
    return output
