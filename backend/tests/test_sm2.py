from datetime import datetime

import pytest

from app.services.sm2 import calculate_sm2


def test_again_resets_progress():
    now = datetime(2026, 11, 22, 12, 0, 0)

    result = calculate_sm2(
        ease_factor=2.5,
        interval_days=10,
        repetitions=4,
        rating=0,
        now=now,
    )

    assert result.repetitions == 0
    assert result.interval_days == 1
    assert result.ease_factor == 2.3
    assert result.due_at == datetime(2026, 11, 23, 12, 0, 0)


def test_hard_increases_repetitions_and_reduces_ease():
    now = datetime(2026, 11, 22, 12, 0, 0)

    result = calculate_sm2(
        ease_factor=2.5,
        interval_days=10,
        repetitions=2,
        rating=2,
        now=now,
    )

    assert result.repetitions == 3
    assert result.interval_days == 12
    assert result.ease_factor == 2.35


def test_good_first_review():
    now = datetime(2026, 11, 22, 12, 0, 0)

    result = calculate_sm2(
        ease_factor=2.5,
        interval_days=0,
        repetitions=0,
        rating=3,
        now=now,
    )

    assert result.repetitions == 1
    assert result.interval_days == 1
    assert result.ease_factor == 2.5
    assert result.due_at == datetime(2026, 11, 23, 12, 0, 0)


def test_good_second_review():
    now = datetime(2026, 11, 22, 12, 0, 0)

    result = calculate_sm2(
        ease_factor=2.5,
        interval_days=1,
        repetitions=1,
        rating=3,
        now=now,
    )

    assert result.repetitions == 2
    assert result.interval_days == 6
    assert result.ease_factor == 2.5


def test_easy_increases_ease_and_interval():
    now = datetime(2026, 11, 22, 12, 0, 0)

    result = calculate_sm2(
        ease_factor=2.5,
        interval_days=6,
        repetitions=2,
        rating=4,
        now=now,
    )

    assert result.repetitions == 3
    assert result.interval_days == 20
    assert result.ease_factor == 2.65


def test_invalid_rating_raises_error():
    with pytest.raises(ValueError):
        calculate_sm2(
            ease_factor=2.5,
            interval_days=1,
            repetitions=1,
            rating=1,
        )