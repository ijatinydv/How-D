from howd.vision.changes import Change
from howd.vision.events import group_changes


def test_distant_simultaneous_marks_stay_separate_and_long_gaps_split():
    changes = [
        Change(100, 300, (0, 1)),
        Change(100, 300, (79,)),
        Change(700, 900, (1, 2)),
        Change(1600, 1800, (2,)),
    ]
    events = list(group_changes(changes, cols=80, duration_ms=1750))
    assert [(e.start_ms, e.end_ms, e.cells) for e in events] == [
        (100, 300, (79,)),
        (100, 900, (0, 1, 2)),
        (1600, 1750, (2,)),
    ]


def test_global_change_is_flagged_and_long_event_is_split():
    changes = [Change(t, t + 200, (0,), global_change=True) for t in range(0, 3600, 400)]
    events = list(group_changes(changes, cols=80, duration_ms=3600))
    assert len(events) == 2
    assert all(e.end_ms - e.start_ms <= 3000 for e in events)
    assert all(e.global_change for e in events)


def test_one_long_change_keeps_its_full_interval():
    events = list(group_changes([Change(0, 6500, (3,))], duration_ms=6500))
    assert [(e.start_ms, e.end_ms) for e in events] == [
        (0, 3000), (3000, 6000), (6000, 6500),
    ]


def test_bridge_between_overlapping_changes_respects_total_span():
    events = group_changes([Change(0, 2800, (0,)), Change(2000, 4500, (2,)),
                            Change(2400, 2600, (1,))])
    assert all(e.end_ms - e.start_ms <= 3000 for e in events)
    assert max(e.end_ms for e in events) == 4500


def test_full_grid_and_row_boundary():
    full = tuple(range(80 * 45))
    assert group_changes([Change(0, 200, full)])[0].cells == full
    assert len(group_changes([Change(0, 200, (79, 80))])) == 2
