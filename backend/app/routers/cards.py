import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from groq import APIError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Card, Review
from app.schemas import (
    CardOut,
    CardReviewOut,
    CardReviewRequest,
    CardUpdate,
    CardVerificationOut,
    DueCardOut,
)
from app.services.card_editing import apply_edit
from app.services.card_verification import verify_card
from app.services.provider_errors import (
    ProviderErrorKind,
    classify_provider_error,
)
from app.services.quality_checks import flag_document
from app.services.sm2 import calculate_sm2

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/cards", tags=["cards"])


@router.get(
    "/due",
    response_model=list[DueCardOut],
)
def get_due_cards(
    db: Session = Depends(get_db),
):
    cards = (
        db.query(Card)
        .filter(Card.due_at <= datetime.utcnow())
        .order_by(Card.due_at.asc())
        .all()
    )

    return cards

@router.get("/reviews/history")
def get_review_history(
    db: Session = Depends(get_db),
):
    reviews = (
        db.query(Review)
        .order_by(Review.reviewed_at.desc())
        .all()
    )

    return [
        {
            "id": review.id,
            "card_id": review.card_id,
            "rating": review.rating,
            "response_time_ms": review.response_time_ms,
            "interval_before": review.interval_before,
            "ease_before": review.ease_before,
            "reviewed_at": review.reviewed_at,
        }
        for review in reviews
    ]

@router.get("/{card_id}", response_model=CardOut)
def get_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(Card, card_id)

    if not card:
        raise HTTPException(status_code=404, detail="Card not found.")

    return card


@router.patch("/{card_id}", response_model=CardOut)
def edit_card(
    card_id: int,
    update: CardUpdate,
    db: Session = Depends(get_db),
):
    card = db.get(Card, card_id)

    if not card:
        raise HTTPException(status_code=404, detail="Card not found.")

    apply_edit(card, update.question, update.answer)
    db.commit()

    # Re-run quality checks so flags reflect the current card content.
    try:
        flag_document(db, card.chunk.document_id)
    except Exception:
        db.rollback()
        # The edit is already saved; only the flag refresh failed.
        logger.exception("Quality check failed for card %d", card_id)

    db.refresh(card)
    return card


@router.delete("/{card_id}", status_code=204)
def delete_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(Card, card_id)

    if not card:
        raise HTTPException(status_code=404, detail="Card not found.")

    db.delete(card)
    db.commit()

    return Response(status_code=204)


@router.post(
    "/{card_id}/review",
    response_model=CardReviewOut,
)
def review_card(
    card_id: int,
    review: CardReviewRequest,
    db: Session = Depends(get_db),
):
    card = db.get(Card, card_id)

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Card not found.",
        )

    # Save the previous scheduling state for review history.
    interval_before = card.interval_days
    ease_before = card.ease_factor

    # Calculate the next spaced-repetition state.
    result = calculate_sm2(
        ease_factor=card.ease_factor,
        interval_days=card.interval_days,
        repetitions=card.repetitions,
        rating=review.rating,
    )

    # Update the card's scheduling state.
    card.ease_factor = result.ease_factor
    card.interval_days = result.interval_days
    card.repetitions = result.repetitions
    card.due_at = result.due_at

    # Save the review history.
    review_row = Review(
        card_id=card.id,
        rating=review.rating,
        response_time_ms=review.response_time_ms,
        interval_before=interval_before,
        ease_before=ease_before,
    )

    db.add(review_row)
    db.commit()
    db.refresh(card)

    return CardReviewOut(
        card_id=card.id,
        rating=review.rating,
        ease_factor=card.ease_factor,
        interval_days=card.interval_days,
        repetitions=card.repetitions,
        due_at=card.due_at,
    )


@router.post(
    "/{card_id}/verify",
    response_model=CardVerificationOut,
)
def verify_card_endpoint(
    card_id: int,
    db: Session = Depends(get_db),
):
    card = db.get(Card, card_id)

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Card not found.",
        )

    try:
        return verify_card(db, card_id)

    except ValueError as exc:
        db.rollback()
        logger.warning(
            "Verification validation failed for card %d: %s",
            card_id,
            exc,
        )
        raise HTTPException(
            status_code=502,
            detail="The verification response was invalid. Please try again later.",
        ) from exc

    except APIError as exc:
        db.rollback()
        decision = classify_provider_error(exc)
        logger.warning(
            "Verification provider error for card %d: %s",
            card_id,
            exc,
        )

        if decision.kind in (
            ProviderErrorKind.DAILY_QUOTA_EXHAUSTED,
            ProviderErrorKind.TEMPORARY_RATE_LIMIT,
            ProviderErrorKind.UNKNOWN,
        ):
            raise HTTPException(
                status_code=429,
                detail="The AI provider's limit was reached. Please try again later.",
            ) from exc

        raise HTTPException(
            status_code=502,
            detail="The AI provider is unavailable. Please try again later.",
        ) from exc

    except Exception as exc:
        db.rollback()
        logger.exception(
            "Verification failed for card %d",
            card_id,
        )
        raise HTTPException(
            status_code=502,
            detail="Card verification failed. Please try again later.",
        ) from exc