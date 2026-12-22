from howd.metrics import score


def test_partial_match():
    result = score([[1, 5]], [[3, 7]])
    assert result.precision == result.recall == 0.5


def test_union_counts_once_and_excludes_touching():
    result = score([[6, 9], [1, 5], [2, 4]], [[5, 7], [7, 8]])
    assert (result.hit, result.predicted, result.actual) == (2, 7, 3)


def test_empty_cases():
    assert score([], [[1, 2]]).recall == 0
    assert score([], [[1, 2]]).precision is None
    assert score([[1, 2]], []).recall is None
    assert score([], []).hit == 0
