"""Spatial and temporal grouping of sparse canvas changes."""

from dataclasses import dataclass
from typing import Iterable

from .changes import Change


@dataclass(frozen=True)
class Event:
    start_ms: int
    end_ms: int
    cells: tuple[int, ...]
    global_change: bool = False
    uncertain: bool = False


def _neighbors(cell: int, cols: int):
    row, col = divmod(cell, cols)
    for y in range(max(0, row - 1), row + 2):
        for x in range(max(0, col - 1), min(cols, col + 2)):
            yield y * cols + x


def _touches(left: set[int], right: set[int], cols: int) -> bool:
    if len(left) > len(right):
        left, right = right, left
    return any(n in right for cell in left for n in _neighbors(cell, cols))


def _components(cells: tuple[int, ...], cols: int) -> list[set[int]]:
    remaining = set(cells)
    parts = []
    while remaining:
        part = {remaining.pop()}
        frontier = list(part)
        while frontier:
            cell = frontier.pop()
            neighbors = remaining.intersection(_neighbors(cell, cols))
            remaining -= neighbors
            part |= neighbors
            frontier.extend(neighbors)
        parts.append(part)
    return parts


def group_changes(
    changes: Iterable[Change], *, cols: int = 80,
    duration_ms: int | None = None, max_gap_ms: int = 600,
    max_event_ms: int = 3000,
) -> list[Event]:
    """Join touching changes over short gaps, preserving disconnected edits."""
    if cols <= 0 or max_gap_ms < 0 or max_event_ms <= 0:
        raise ValueError("invalid grouping parameters")
    active: list[Event] = []
    finished: list[Event] = []
    pieces = []
    for change in changes:
        if change.end_ms <= change.start_ms:
            raise ValueError("change intervals must be nonempty")
        for start in range(change.start_ms, change.end_ms, max_event_ms):
            pieces.append(Change(start, min(change.end_ms, start + max_event_ms),
                                 change.cells, change.global_change, change.uncertain))
    for change in sorted(pieces, key=lambda item: (item.start_ms, item.end_ms)):
        for component in _components(change.cells, cols):
            end = min(change.end_ms, duration_ms) if duration_ms is not None else change.end_ms
            if end <= change.start_ms:
                continue
            matches = [event for event in active if
                       change.start_ms - event.end_ms <= max_gap_ms and
                       change.start_ms >= event.start_ms and
                       max(end, event.end_ms) - event.start_ms <= max_event_ms and
                       _touches(set(event.cells), component, cols)]
            if matches:
                start = min(e.start_ms for e in matches)
                # Pairwise checks cannot bound a union when a short edit
                # connects two overlapping events with different end times.
                matches = [e for e in matches if e.end_ms - start <= max_event_ms]
                end = max([end] + [e.end_ms for e in matches])
                cells = component.union(*(set(e.cells) for e in matches))
                active = [e for e in active if e not in matches]
                active.append(Event(start, end, tuple(sorted(cells)),
                                    change.global_change or any(e.global_change for e in matches),
                                    change.uncertain or any(e.uncertain for e in matches)))
            else:
                active.append(Event(change.start_ms, min(end, change.start_ms + max_event_ms),
                                    tuple(sorted(component)), change.global_change, change.uncertain))
        still_active = []
        for event in active:
            if change.start_ms - event.end_ms > max_gap_ms:
                finished.append(event)
            else:
                still_active.append(event)
        active = still_active
    return sorted(finished + active, key=lambda event: (event.start_ms, event.end_ms, event.cells))
