import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Document


@pytest.fixture
def env():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override

    try:
        yield TestClient(app), Session
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


def test_list_documents_returns_documents(env):
    client, Session = env

    db = Session()
    db.add_all([
        Document(
            filename="notes.pdf",
            status="completed",
            total_chunks=5,
            processed_chunks=5,
            failed_chunks=0,
        ),
        Document(
            filename="chapter.docx",
            status="processing",
            total_chunks=3,
            processed_chunks=1,
            failed_chunks=0,
        ),
    ])
    db.commit()
    db.close()

    response = client.get("/documents")

    assert response.status_code == 200
    assert len(response.json()) == 2

    filenames = {
        document["filename"] for document in response.json()
    }
    assert filenames == {"notes.pdf", "chapter.docx"}


def test_list_documents_returns_empty_list(env):
    client, _ = env

    response = client.get("/documents")

    assert response.status_code == 200
    assert response.json() == []