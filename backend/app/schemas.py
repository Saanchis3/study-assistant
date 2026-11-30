from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    status: str
    error: str | None
    total_chunks: int
    processed_chunks: int
    failed_chunks: int
    created_at: datetime


class FlagOut(BaseModel):
    code: str
    message: str
    page: int | None = None
    severity: str = "warning"

class CardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    chunk_id: int
    question: str
    answer: str
    card_type: str
    source_quote: str
    prompt_version: str
    due_at: datetime
    edited_at: datetime | None = None
    original_answer: str | None = None
    flags: list[FlagOut] = []


class CardUpdate(BaseModel):
    question: str | None = Field(default=None, max_length=2000)
    answer: str | None = Field(default=None, max_length=4000)

    @field_validator("question", "answer")
    @classmethod
    def not_blank(cls, v):
        if v is not None and not v.strip():
            raise ValueError("must not be blank")
        return v

    @model_validator(mode="after")
    def at_least_one_field(self):
        if self.question is None and self.answer is None:
            raise ValueError("Provide a question, an answer, or both.")
        return self


class SourceOut(BaseModel):
    title: str | None = None
    url: str


class CardVerificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    card_id: int
    status: str  # discrepancy / none_found / unable_to_verify
    explanation: str
    sources: list[SourceOut] = []
    checked_at: datetime
class CardReviewRequest(BaseModel):
    rating: int = Field(..., description="0=Again, 2=Hard, 3=Good, 4=Easy")
    response_time_ms: int | None = Field(default=None, ge=0)

    @field_validator("rating")
    @classmethod
    def valid_rating(cls, v):
        if v not in {0, 2, 3, 4}:
            raise ValueError("Rating must be 0, 2, 3, or 4.")
        return v


class CardReviewOut(BaseModel):
    card_id: int
    rating: int
    ease_factor: float
    interval_days: int
    repetitions: int
    due_at: datetime   
class DueCardOut(BaseModel):
    id: int
    question: str
    answer: str
    card_type: str
    source_quote: str
    due_at: datetime    