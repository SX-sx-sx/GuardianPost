"""SQLModel tables for GuardianPost.

Privacy note: we never persist the raw OCR text. Only redacted text is stored.
Scam signals store human-readable reasons, not the sensitive source strings.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlmodel import JSON, Column, Field, SQLModel


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Household(SQLModel, table=True):
    """One main (owner) account plus up to 5 member accounts."""

    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = "My household"
    owner_id: int = Field(index=True, foreign_key="user.id")
    created_at: datetime = Field(default_factory=_now)


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(index=True)
    email: str = Field(default="", index=True, unique=True)
    role: str = Field(default="member")  # owner | member  (legacy: family→owner, senior→member)
    pin_hash: str = ""
    household_id: Optional[int] = Field(default=None, index=True, foreign_key="household.id")
    age_band: str = Field(default="adults")  # kids | teens | adults | seniors | family | all
    is_active: bool = True
    reset_token_hash: Optional[str] = None
    reset_token_expires: Optional[datetime] = None
    created_at: datetime = Field(default_factory=_now)


class HouseholdEvent(SQLModel, table=True):
    """Member activity streamed to the household owner dashboard."""

    id: Optional[int] = Field(default=None, primary_key=True)
    household_id: int = Field(index=True, foreign_key="household.id")
    actor_id: int = Field(index=True, foreign_key="user.id")
    event_type: str = ""  # document_checked | quiz_completed | game_played | drill_response | member_created
    summary: str = ""
    payload: dict = Field(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=_now)



class Document(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    owner_id: int = Field(index=True, foreign_key="user.id")
    uploaded_by_id: int = Field(foreign_key="user.id")

    image_path: Optional[str] = None
    redacted_text: str = ""
    redacted_pii: List[str] = Field(default_factory=list, sa_column=Column(JSON))

    doc_type: str = "unknown"
    sender: Optional[str] = None
    amount: Optional[str] = None
    due_date: Optional[str] = None

    created_at: datetime = Field(default_factory=_now)


class ScamAssessment(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    document_id: int = Field(index=True, foreign_key="document.id")

    score: int = 0  # 0-100
    tier: str = "safe"  # "safe" | "caution" | "scam"
    signals: List[dict] = Field(default_factory=list, sa_column=Column(JSON))
    explanation: str = ""
    advice: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    action_steps: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    bill_breakdown: Optional[dict] = Field(default=None, sa_column=Column(JSON))
    explanation_source: str = "template"  # "template" | "llm"

    created_at: datetime = Field(default_factory=_now)


class Alert(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    document_id: int = Field(index=True, foreign_key="document.id")
    recipient_id: int = Field(index=True, foreign_key="user.id")
    severity: str = "info"  # "info" | "warning" | "critical"
    status: str = "new"  # "new" | "seen" | "resolved"
    created_at: datetime = Field(default_factory=_now)


class AuditLog(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    actor_id: Optional[int] = Field(default=None, foreign_key="user.id")
    action: str = ""
    target: str = ""
    created_at: datetime = Field(default_factory=_now)


class NotificationLog(SQLModel, table=True):
    """Mock/real SMS and email dispatch log for family alerts."""

    id: Optional[int] = Field(default=None, primary_key=True)
    recipient_id: int = Field(index=True, foreign_key="user.id")
    channel: str = "in_app"  # in_app | sms | email
    subject: str = ""
    body: str = ""
    document_id: Optional[int] = Field(default=None, foreign_key="document.id")
    alert_id: Optional[int] = Field(default=None, foreign_key="alert.id")
    created_at: datetime = Field(default_factory=_now)


class Simulation(SQLModel, table=True):
    """Family phishing drill — fake scam message sent to practice awareness."""

    id: Optional[int] = Field(default=None, primary_key=True)
    family_id: int = Field(index=True, foreign_key="user.id")
    senior_id: int = Field(index=True, foreign_key="user.id")
    scam_type: str = "utility"
    message: str = ""
    response: str = "pending"  # pending | passed | failed
    created_at: datetime = Field(default_factory=_now)


class UserSession(SQLModel, table=True):
    """DB-backed sessions — survives server restarts and multi-worker deployments."""

    id: Optional[int] = Field(default=None, primary_key=True)
    token_hash: str = Field(index=True, unique=True)  # SHA-256 of the raw cookie token
    csrf: str = ""
    user_id: int = Field(index=True, foreign_key="user.id")
    expires_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc) + timedelta(days=7))
    created_at: datetime = Field(default_factory=_now)


class InboxItemState(SQLModel, table=True):
    """Per-user state for aggregated inbox items (which have composite keys like
    "alert-5"/"event-12"). Lets members archive/clear items Outlook-style without
    touching the underlying alerts/events/drills."""

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    item_key: str = Field(index=True)  # matches InboxItem.id
    state: str = "archived"  # archived
    created_at: datetime = Field(default_factory=_now)


class AnalysisCache(SQLModel, table=True):
    """Cached safety-profile payloads with a TTL.

    Keyed by `subject` like "user:3" or "household:1". A background warmer
    regenerates entries near expiry so a profile is ready the instant a user
    opens the Analysis page. `payload` holds the analysis result dict.
    """

    id: Optional[int] = Field(default=None, primary_key=True)
    subject: str = Field(index=True, unique=True)  # "user:<id>" | "household:<id>"
    payload: dict = Field(default_factory=dict, sa_column=Column(JSON))
    generated_at: datetime = Field(default_factory=_now)
    expires_at: datetime = Field(default_factory=_now, index=True)


class CalendarEntry(SQLModel, table=True):
    """Household calendar — manual events with private or shared visibility."""

    id: Optional[int] = Field(default=None, primary_key=True)
    household_id: int = Field(index=True, foreign_key="household.id")
    created_by_id: int = Field(index=True, foreign_key="user.id")
    title: str = ""
    description: str = ""
    event_date: str = ""  # YYYY-MM-DD
    start_time: Optional[str] = None  # HH:MM
    end_time: Optional[str] = None
    all_day: bool = True
    visibility: str = "private"  # private | household
    event_kind: str = "custom"  # custom | reminder
    color: str = "#c45a3c"
    created_at: datetime = Field(default_factory=_now)
    updated_at: datetime = Field(default_factory=_now)
