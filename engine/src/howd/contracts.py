"""Version 1 portable lesson contract."""

from __future__ import annotations

from pathlib import PurePosixPath
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Media(StrictModel):
    src: str
    poster: str
    width: int = Field(gt=0)
    height: int = Field(gt=0)
    durationMs: int = Field(gt=0)

    @field_validator("src", "poster")
    @classmethod
    def local_path(cls, value: str) -> str:
        path = PurePosixPath(value)
        if (not value or "\\" in value or ":" in value or "?" in value or "#" in value or value.startswith("/")
                or any(part in (".", "..") for part in value.split("/"))
                or path.as_posix() != value):
            raise ValueError("asset path must be a local relative path")
        return value


class Grid(StrictModel):
    cols: int = Field(gt=0)
    rows: int = Field(gt=0)


class Link(StrictModel):
    targetId: str = Field(min_length=1)
    relation: Literal["possible_context", "verified_context"]
    evidenceMs: int = Field(ge=0)
    origin: Literal["model", "rule", "author"]


class Event(StrictModel):
    id: str = Field(min_length=1)
    startMs: int = Field(ge=0)
    endMs: int = Field(gt=0)
    cells: list[int]
    kind: Literal["edit", "control", "board_step"]
    label: str = Field(min_length=1)
    origin: Literal["model", "rule", "author"]
    reviewed: bool
    broad: bool = False
    boardRole: Literal["operation", "equation"] | None = None
    evidenceMs: list[int] = Field(min_length=1)
    links: list[Link]
    confidence: float | None = Field(default=None, ge=0, le=1)
    crop: tuple[float, float, float, float] | None = None
    thumbnail: str | None = None

    @field_validator("crop", mode="before")
    @classmethod
    def json_crop(cls, value: object) -> object:
        return tuple(value) if isinstance(value, list) else value

    @model_validator(mode="after")
    def local_invariants(self) -> Event:
        if self.endMs <= self.startMs:
            raise ValueError("event end must follow start")
        if self.cells != sorted(set(self.cells)):
            raise ValueError("cells must be sorted and unique")
        if not self.cells and self.kind != "control":
            raise ValueError("only control events may have empty cells")
        if self.evidenceMs != sorted(set(self.evidenceMs)):
            raise ValueError("evidence timestamps must be sorted and unique")
        if self.crop is not None:
            check_rect(self.crop)
        if self.thumbnail is not None:
            Media.local_path(self.thumbnail)
        return self


def check_rect(rect: tuple[float, float, float, float]) -> None:
    x, y, width, height = rect
    if not (0 <= x < 1 and 0 <= y < 1 and 0 < width <= 1 - x and 0 < height <= 1 - y):
        raise ValueError("rectangle must fit within normalized frame")


class Lesson(StrictModel):
    version: Literal[1]
    id: str = Field(min_length=1)
    category: Literal["art", "ui", "math_board"]
    media: Media
    canvas: tuple[float, float, float, float]
    grid: Grid
    events: list[Event]

    @field_validator("canvas", mode="before")
    @classmethod
    def json_canvas(cls, value: object) -> object:
        return tuple(value) if isinstance(value, list) else value

    @model_validator(mode="after")
    def semantic_invariants(self) -> Lesson:
        check_rect(self.canvas)
        by_id = {event.id: event for event in self.events}
        if len(by_id) != len(self.events):
            raise ValueError("duplicate event IDs")
        for event in self.events:
            if event.endMs > self.media.durationMs:
                raise ValueError("event exceeds media duration")
            if any(cell < 0 or cell >= self.grid.cols * self.grid.rows for cell in event.cells):
                raise ValueError("cell outside grid")
            if any(t < 0 or t > self.media.durationMs for t in event.evidenceMs):
                raise ValueError("evidence exceeds media duration")
            for link in event.links:
                if link.targetId not in by_id:
                    raise ValueError("dangling link")
                if by_id[link.targetId].startMs >= event.startMs:
                    raise ValueError("context must point to an earlier event")
                if link.evidenceMs > self.media.durationMs:
                    raise ValueError("link evidence exceeds media duration")
        return self
