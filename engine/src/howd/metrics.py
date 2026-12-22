"""Duration-weighted retrieval metrics on half-open intervals."""

from typing import NamedTuple


class Score(NamedTuple):
    hit: int
    predicted: int
    actual: int

    @property
    def precision(self):
        return self.hit / self.predicted if self.predicted else None

    @property
    def recall(self):
        return self.hit / self.actual if self.actual else None


def union(intervals):
    merged = []
    for start, end in sorted(intervals):
        if end <= start:
            raise ValueError("Expected a positive duration")
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    return merged


def score(predicted, actual):
    p, a = union(predicted), union(actual)
    hit = sum(max(0, min(y, v) - max(x, u)) for x, y in p for u, v in a)
    return Score(hit, sum(y-x for x, y in p), sum(v-u for u, v in a))
