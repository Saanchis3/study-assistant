from datetime import datetime

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Card, Chunk, Document, Review


def create_test_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    TestingSessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
    )

    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    return TestClient(app), TestingSessionLocal, engine


def create_card(db):
    document = Document(
        filename="test.pdf",
        status="done",
        total_chunks=1,
        processed_chunks=1,
        failed_chunks=0,
    )
    db.add(document)
    db.flush()

    chunk = Chunk(
        document_id=document.id,
        chunk_index=0,
        text="Test chunk content.",
        page_start=1,
        page_end=1,
        char_start=0,
        char_end=20,
    )
    db.add(chunk)
    db.flush()

    card = Card(
        chunk_id=chunk.id,
        question="What is testing?",
        answer="Testing checks whether software works correctly.",
        card_type="qa",
        source_quote="Testing checks whether software works correctly.",
        prompt_version="test",
        ease_factor=2.5,
        interval_days=0,
        repetitions=0,
        due_at=datetime(2026, 11, 22, 12, 0, 0),
    )
    db.add(card)
    db.commit()
    db.refresh(card)

    return card


def test_review_card_updates_schedule_and_creates_review():
    client, SessionLocal, engine = create_test_client()

    try:
        db = SessionLocal()
        card = create_card(db)
        card_id = card.id
        db.close()

        response = client.post(
            f"/cards/{card_id}/review",
            json={
                "rating": 3,
                "response_time_ms": 4200,
            },
        )

        assert response.status_code == 200

        data = response.json()

        assert data["card_id"] == card_id
        assert data["rating"] == 3
        assert data["ease_factor"] == 2.5
        assert data["interval_days"] == 1
        assert data["repetitions"] == 1

        db = SessionLocal()

        updated_card = db.get(Card, card_id)

        assert updated_card.interval_days == 1
        assert updated_card.repetitions == 1
        assert updated_card.ease_factor == 2.5

        reviews = db.query(Review).filter_by(card_id=card_id).all()

        assert len(reviews) == 1
        assert reviews[0].rating == 3
        assert reviews[0].response_time_ms == 4200
        assert reviews[0].interval_before == 0
        assert reviews[0].ease_before == 2.5

        db.close()

    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_review_missing_card_returns_404():
    client, _, engine = create_test_client()

    try:
        response = client.post(
            "/cards/999999/review",
            json={"rating": 3},
        )

        assert response.status_code == 404
        assert response.json()["detail"] == "Card not found."

    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_review_invalid_rating_returns_422():
    client, _, engine = create_test_client()

    try:
        response = client.post(
            "/cards/1/review",
            json={"rating": 1},
        )

        assert response.status_code == 422

    finally:
        app.dependency_overrides.clear()
        engine.dispose()