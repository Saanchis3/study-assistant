from datetime import datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Card, Chunk, Document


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


def create_card(db, due_at, question):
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
        question=question,
        answer="Test answer.",
        card_type="qa",
        source_quote="Test answer.",
        prompt_version="test",
        ease_factor=2.5,
        interval_days=1,
        repetitions=1,
        due_at=due_at,
    )
    db.add(card)
    db.commit()
    db.refresh(card)

    card_id = card.id

    return card_id


def test_due_cards_returns_only_due_cards():
    client, SessionLocal, engine = create_test_client()

    try:
        db = SessionLocal()

        past_card_id = create_card(
            db,
            datetime.utcnow() - timedelta(days=1),
            "Due card",
        )

        future_card_id = create_card(
            db,
            datetime.utcnow() + timedelta(days=1),
            "Future card",
        )

        db.close()

        response = client.get("/cards/due")

        assert response.status_code == 200

        data = response.json()

        assert len(data) == 1
        assert data[0]["id"] == past_card_id
        assert data[0]["question"] == "Due card"

        assert data[0]["due_at"] is not None

        assert future_card_id not in [card["id"] for card in data]

    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_due_cards_returns_empty_list_when_nothing_is_due():
    client, SessionLocal, engine = create_test_client()

    try:
        db = SessionLocal()

        create_card(
            db,
            datetime.utcnow() + timedelta(days=1),
            "Future card",
        )

        db.close()

        response = client.get("/cards/due")

        assert response.status_code == 200
        assert response.json() == []

    finally:
        app.dependency_overrides.clear()
        engine.dispose()