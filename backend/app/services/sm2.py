from dataclasses import dataclass
from datetime import datetime, timedelta


@dataclass
class SM2Result:
    ease_factor: float
    interval_days: int
    repetitions: int
    due_at: datetime


def calculate_sm2(
    *,
    ease_factor: float,
    interval_days: int,
    repetitions: int,
    rating: int,
    now: datetime | None = None,
) -> SM2Result:
    """
    Calculate the next spaced-repetition state for a card.

    Ratings:
        0 = Again
        2 = Hard
        3 = Good
        4 = Easy
    """

    if rating not in {0, 2, 3, 4}:
        raise ValueError("Rating must be 0, 2, 3, or 4.")

    if now is None:
        now = datetime.utcnow()

    # Again: reset the learning progress.
    if rating == 0:
        new_repetitions = 0
        new_interval = 1
        new_ease = max(1.3, ease_factor - 0.20)

    # Hard: keep progress, but make the next interval shorter.
    elif rating == 2:
        new_repetitions = repetitions + 1

        if repetitions == 0:
            new_interval = 1
        elif repetitions == 1:
            new_interval = 2
        else:
            new_interval = max(1, round(interval_days * 1.2))

        new_ease = max(1.3, ease_factor - 0.15)

    # Good: normal SM-2 progression.
    elif rating == 3:
        new_repetitions = repetitions + 1

        if repetitions == 0:
            new_interval = 1
        elif repetitions == 1:
            new_interval = 6
        else:
            new_interval = max(1, round(interval_days * ease_factor))

        new_ease = ease_factor

    # Easy: increase the ease factor and interval.
    else:
        new_repetitions = repetitions + 1

        if repetitions == 0:
            new_interval = 2
        elif repetitions == 1:
            new_interval = 8
        else:
            new_interval = max(1, round(interval_days * ease_factor * 1.3))

        new_ease = min(3.0, ease_factor + 0.15)

    new_due_at = now + timedelta(days=new_interval)

    return SM2Result(
        ease_factor=round(new_ease, 2),
        interval_days=new_interval,
        repetitions=new_repetitions,
        due_at=new_due_at,
    )