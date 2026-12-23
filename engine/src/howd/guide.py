"""Standalone study guides for reviewed HOW'D manifests."""
import re

from .contracts import Lesson, check_rect


def words(text):
    return set(re.findall(r"\w+", text.lower())) - {"a", "the", "how", "to", "i", "do", "and", "with"}


class Guide:
    def __init__(self, lesson: Lesson, goal, level="beginner", box=None):
        if not 1 <= len(goal.strip()) <= 160 or level not in ("beginner", "advanced"):
            raise ValueError("Use a short goal and a supported experience level")
        self.goal, self.level = goal.strip(), level
        self.duration = lesson.media.durationMs
        self.events = {e.id: e for e in lesson.events if e.reviewed}
        self.parents = {key: [link.targetId for link in e.links
                              if link.relation == "verified_context" and link.targetId in self.events
                              and self.events[link.targetId].startMs < e.startMs]
                        for key, e in self.events.items()}
        if box is not None:
            check_rect(box)
            x, y, w, h = box
            cols, rows = lesson.grid.cols, lesson.grid.rows

        def hits(e):
            return box is None or any(
                x*cols < c%cols+1 and c%cols < (x+w)*cols and
                y*rows < c//cols+1 and c//cols < (y+h)*rows for c in e.cells)

        terms = words(goal)
        self.matches = sorted((k for k, e in self.events.items() if hits(e)),
                              key=lambda k: (-len(terms & words(self.events[k].label)),
                                             self.events[k].broad, self.events[k].startMs))[:12]

    def expand(self, keys):
        seen, pending = set(), list(keys)
        while pending:
            key = pending.pop()
            if key not in seen:
                seen.add(key)
                pending.extend(self.parents[key])
        return sorted(seen, key=lambda k: self.events[k].startMs)

    def render(self, ranking, tips=None):
        steps = []
        for key in self.expand(ranking):
            e = self.events[key]
            step = dict(id=key, action=e.label, startMs=max(0, e.startMs-1000),
                        endMs=min(self.duration, e.endMs+850), context=key not in ranking)
            if tips:
                step.update(tips[key])
            else:
                step["practice"] = ("Pause after this change and reproduce it before continuing."
                                    if self.level == "beginner" else
                                    "Predict the next change, then check it against the replay.")
            steps.append(step)
        return dict(goal=self.goal, level=self.level, ranking=ranking, steps=steps)

    def offline(self):
        return dict(mode="offline", **self.render(self.matches[:3]))
