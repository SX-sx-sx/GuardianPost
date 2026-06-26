"""Extended API schemas for GuardianPost."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    name: str = ""  # legacy
    pin: str = ""
    email: str = ""
    password: str = ""


class SignupRequest(BaseModel):
    email: str
    password: str
    name: str
    household_name: str = "My household"


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class UserOut(BaseModel):
    id: int
    name: str
    role: str
    email: str = ""
    household_id: Optional[int] = None
    age_band: str = "adults"


class CreateMemberRequest(BaseModel):
    name: str
    email: EmailStr
    password: str
    age_band: str = "adults"


class ResetMemberPasswordRequest(BaseModel):
    new_password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class GameCompleteRequest(BaseModel):
    game_id: str
    title: str = ""
    game_type: str = ""
    score: Optional[int] = None
    accuracy: Optional[int] = None  # percent 0-100


class SendSimulationRequest(BaseModel):
    senior_name: str
    scam_type: str = "utility"


class MemberOut(BaseModel):
    id: int
    name: str
    email: str
    age_band: str
    is_active: bool
    created_at: datetime


class HouseholdOverviewOut(BaseModel):
    household_id: int
    household_name: str
    owner: dict
    members: List[dict]
    owner_stats: dict
    aggregated: dict
    recent_events: List[dict]


class SignalOut(BaseModel):
    id: str
    label: str
    reason: str
    weight: int


class BillLineOut(BaseModel):
    label: str
    amount: str
    note: str


class BillBreakdownOut(BaseModel):
    summary: str
    line_items: List[BillLineOut]
    dispute_hint: Optional[str] = None
    is_likely_legitimate: bool = False


class AssessmentOut(BaseModel):
    score: int
    tier: str
    signals: List[SignalOut]
    explanation: str
    advice: List[str]
    action_steps: List[str] = []
    bill_breakdown: Optional[BillBreakdownOut] = None
    explanation_source: str


class SimilarDocOut(BaseModel):
    document_id: int
    doc_type: str
    sender: Optional[str]
    tier: str
    score: int
    created_at: str
    shared_signals: List[str]
    message: str


class DocumentOut(BaseModel):
    id: int
    owner_id: int
    uploaded_by_id: int
    doc_type: str
    sender: Optional[str]
    amount: Optional[str]
    due_date: Optional[str]
    redacted_text: str
    redacted_pii: List[str]
    created_at: datetime
    assessment: Optional[AssessmentOut] = None
    similar: List[SimilarDocOut] = []


class AlertOut(BaseModel):
    id: int
    document_id: int
    severity: str
    status: str
    created_at: datetime
    doc_type: str
    sender: Optional[str]
    tier: str
    score: int


class FamilyFeedOut(BaseModel):
    documents: List[DocumentOut]
    alerts: List[AlertOut]


class GuestCheckRequest(BaseModel):
    text: str


class CheckResultOut(BaseModel):
    score: int
    tier: str
    signals: List[SignalOut]
    explanation: str
    advice: List[str]
    action_steps: List[str]
    doc_type: str
    sender: Optional[str] = None
    amount: Optional[str] = None
    due_date: Optional[str] = None
    bill_breakdown: Optional[BillBreakdownOut] = None
    privacy_note: str
    explanation_source: str
    saved: bool = False


class CalendarEventOut(BaseModel):
    document_id: int
    title: str
    due_date: str
    amount: Optional[str]
    tier: str
    doc_type: str


class CalendarPersonOut(BaseModel):
    id: int
    name: str
    role: str
    color: str


class CalendarFeedItemOut(BaseModel):
    id: str
    title: str
    description: str = ""
    event_date: str
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    all_day: bool = True
    source: str  # document | custom
    kind: str  # bill | custom | reminder
    visibility: str
    tier: Optional[str] = None
    amount: Optional[str] = None
    color: str
    assignee_id: int
    assignee_name: str
    created_by_id: int
    created_by_name: str
    document_id: Optional[int] = None
    entry_id: Optional[int] = None
    message: Optional[str] = None


class CreateCalendarEntryRequest(BaseModel):
    title: str
    event_date: str
    description: str = ""
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    all_day: bool = True
    visibility: str = "private"  # private | household
    color: Optional[str] = None

    @field_validator("event_date")
    @classmethod
    def validate_event_date(cls, v: str) -> str:
        from datetime import datetime
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError:
            raise ValueError("event_date must be in YYYY-MM-DD format")
        return v


class UpdateCalendarEntryRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    event_date: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    all_day: Optional[bool] = None
    visibility: Optional[str] = None
    color: Optional[str] = None


class NotificationOut(BaseModel):
    id: int
    channel: str
    subject: str
    body: str
    document_id: Optional[int]
    created_at: datetime


class InboxItemOut(BaseModel):
    id: str
    kind: str  # scan | training | drill | household
    title: str
    body: str
    href: str
    tier: Optional[str] = None
    unread: bool = False
    archived: bool = False
    created_at: datetime


class InboxActionRequest(BaseModel):
    item_id: str
    archived: bool = True


class ShareSummaryOut(BaseModel):
    subject: str
    body: str
    sms_body: str


class SimulationOut(BaseModel):
    id: int
    senior_name: str
    scam_type: str
    message: str
    response: str
    created_at: datetime


class QuizQuestionOut(BaseModel):
    id: str
    question: str
    options: List[str]


class QuizSubmitRequest(BaseModel):
    answers: Dict[str, int]


class QuizResultOut(BaseModel):
    score: int
    total: int
    percent: int
    feedback: List[Dict[str, Any]]


class LessonSectionOut(BaseModel):
    heading: str
    body: str
    example: Optional[str] = None  # a concrete real-world illustration


class CourseOut(BaseModel):
    id: str
    title: str
    icon: str
    age_band: str
    level: str
    duration_min: int
    description: str
    lesson_ids: List[str]
    tags: List[str] = []


class LessonOut(BaseModel):
    id: str
    course_id: Optional[str] = None
    title: str
    age_band: str
    duration_min: int
    intro: Optional[str] = None
    objectives: List[str] = []
    sections: List[LessonSectionOut]
    key_takeaway: str
    recap: List[str] = []
    source: str = "static"


class TriageMessageOut(BaseModel):
    id: str
    channel: str = "sms"
    sender: str = ""
    text: str
    label: str  # "scam" | "safe"
    difficulty: int = 1
    red_flags: List[str] = []
    why: str = ""


class GameOut(BaseModel):
    id: str
    title: str
    type: str
    age_band: str
    icon: str = "🎮"
    scenario: Optional[str] = None
    options: Optional[List[str]] = None
    correct: Optional[int] = None
    prompt: Optional[str] = None
    content: Optional[str] = None
    flags: Optional[List[str]] = None
    pairs: Optional[List[Dict[str, str]]] = None
    messages: Optional[List[TriageMessageOut]] = None
    explanation: str = ""
    source: str = "static"


class GenerateLessonRequest(BaseModel):
    topic: str
    age_band: str = "all"


class GenerateGameRequest(BaseModel):
    age_band: str = "all"
    game_type: str = "scenario_quiz"


class GenerateQuizRequest(BaseModel):
    age_band: str = "all"
    topic: Optional[str] = None
    count: int = Field(default=5, ge=1, le=10)


class DynamicQuizQuestionOut(BaseModel):
    id: str
    question: str
    options: List[str]
    correct: int
    explanation: str
    source: str = "static"


class GenerateQuizOut(BaseModel):
    questions: List[DynamicQuizQuestionOut]
    llm_enabled: bool


class DynamicQuizSubmitRequest(BaseModel):
    questions: List[Dict[str, Any]]
    answers: Dict[str, int]


class InferenceOut(BaseModel):
    source: str
    composite_risk_score: int
    risk_level: str
    summary: str
    scam_patterns: List[str] = []
    issues_summary: List[str] = []
    vulnerabilities: List[str] = []
    recommendations: List[str] = []
    outlook: str = ""


class CacheMetaOut(BaseModel):
    generated_at: Optional[str] = None
    fresh: bool = True


class AnalysisOut(BaseModel):
    user_id: int
    name: str
    email: str
    role: str
    age_band: str
    metrics: Dict[str, Any]
    top_signals: List[Dict[str, Any]]
    issues_faced: List[Dict[str, Any]]
    recent_checks: List[Dict[str, Any]]
    inference: InferenceOut
    cache: Optional[CacheMetaOut] = Field(default=None, alias="_cache")

    model_config = {"populate_by_name": True}


class HouseholdAnalysisOut(BaseModel):
    household_id: int
    household_name: str
    profiles: List[AnalysisOut]
    household_inference: Dict[str, Any]
    cache: Optional[CacheMetaOut] = Field(default=None, alias="_cache")

    model_config = {"populate_by_name": True}


class AskQuestionRequest(BaseModel):
    question: str = Field(..., min_length=5, max_length=500)
