"""Content endpoints: academy, trending scams, gallery, quiz."""
from __future__ import annotations

import json
import random
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import auth
from app.config import get_settings
from app.db import get_session
from app.models import User
from app.schemas import (
    CourseOut,
    DynamicQuizSubmitRequest,
    GameCompleteRequest,
    GameOut,
    GenerateGameRequest,
    GenerateLessonRequest,
    GenerateQuizOut,
    GenerateQuizRequest,
    LessonOut,
    QuizQuestionOut,
    QuizResultOut,
    QuizSubmitRequest,
)
from app.services.household import emit_event, get_household
from app.services import education_ai
from app.services.llm_router import get_router

router = APIRouter(prefix="/content", tags=["content"])

_DATA = Path(__file__).resolve().parent.parent / "data"


def _load(name: str):
    return json.loads((_DATA / name).read_text())


@router.get("/trending-scams")
def trending_scams() -> list:
    return _load("trending_scams.json")


@router.get("/scam-gallery")
def scam_gallery() -> list:
    return _load("scam_gallery.json")


@router.get("/courses", response_model=List[CourseOut])
def list_courses(age_band: Optional[str] = Query(None)) -> List[CourseOut]:
    items = _load("courses.json")
    if age_band and age_band != "all":
        items = [c for c in items if c["age_band"] in (age_band, "all")]
    return [CourseOut(**c) for c in items]


@router.get("/lessons", response_model=List[LessonOut])
def list_lessons(
    course_id: Optional[str] = Query(None),
    age_band: Optional[str] = Query(None),
) -> List[LessonOut]:
    items = _load("lessons.json")
    if course_id:
        items = [l for l in items if l.get("course_id") == course_id]
    elif age_band and age_band != "all":
        items = [l for l in items if l["age_band"] in (age_band, "all")]
    return [LessonOut(**{**l, "source": "static"}) for l in items]


@router.get("/lessons/{lesson_id}", response_model=LessonOut)
def get_lesson(lesson_id: str) -> LessonOut:
    for l in _load("lessons.json"):
        if l["id"] == lesson_id:
            return LessonOut(**{**l, "source": "static"})
    from fastapi import HTTPException

    raise HTTPException(status_code=404, detail="Lesson not found")


_TRIAGE_ROUND_SIZE = 8

_BAND_LABELS = {
    "kids": "Kids",
    "teens": "Teens",
    "adults": "Adults",
    "seniors": "Seniors",
    "family": "the Family",
    "all": "Everyone",
}


def _build_triage_game(age_band: Optional[str]) -> Optional[dict]:
    """Assemble one 'Scam or Safe?' round from the message pool for this band.

    Picks a balanced, shuffled set so the round mixes scam and safe messages
    and isn't identical every visit. Returns None if there aren't enough.
    """
    pool = _load("triage_messages.json")
    band = age_band or "all"
    if band != "all":
        pool = [m for m in pool if m["age_band"] in (band, "all")]

    scams = [m for m in pool if m["label"] == "scam"]
    safes = [m for m in pool if m["label"] == "safe"]
    if len(scams) < 2 or len(safes) < 2:
        return None

    random.shuffle(scams)
    random.shuffle(safes)
    half = _TRIAGE_ROUND_SIZE // 2
    chosen = scams[:half] + safes[:half]
    # backfill if one side is short so we still reach the round size
    leftovers = scams[half:] + safes[half:]
    random.shuffle(leftovers)
    while len(chosen) < _TRIAGE_ROUND_SIZE and leftovers:
        chosen.append(leftovers.pop())
    chosen.sort(key=lambda m: m.get("difficulty", 1))  # ramp easy -> hard

    label = _BAND_LABELS.get(band, "Everyone")
    return {
        "id": f"triage-{band}",
        "title": "Scam or Safe?",
        "type": "inbox_triage",
        "age_band": band,
        "icon": "🛡️",
        "prompt": f"Sort each message before the timer runs out — built for {label}.",
        "messages": chosen,
        "explanation": "The fastest way to get sharp: judge real-looking messages under pressure, just like real life.",
        "source": "static",
    }


@router.get("/games", response_model=List[GameOut])
def list_games(age_band: Optional[str] = Query(None)) -> List[GameOut]:
    items = _load("games.json")
    if age_band and age_band != "all":
        items = [g for g in items if g["age_band"] in (age_band, "all")]
    # The flagship triage game leads the list, freshly assembled per request.
    triage = _build_triage_game(age_band)
    games = ([triage] if triage else []) + items
    return [GameOut(**g) for g in games]


@router.post("/generate/lesson", response_model=LessonOut, dependencies=[Depends(auth.csrf_protect)])
def generate_lesson(
    body: GenerateLessonRequest,
    user: User = Depends(auth.get_current_user),
) -> LessonOut:
    data = education_ai.generate_lesson(body.topic.strip(), body.age_band)
    return LessonOut(
        id=data["id"],
        course_id=None,
        title=data["title"],
        age_band=data["age_band"],
        duration_min=data.get("duration_min", 5),
        sections=data["sections"],
        key_takeaway=data["key_takeaway"],
        source=data.get("source", "template"),
    )


@router.post("/generate/game", response_model=GameOut, dependencies=[Depends(auth.csrf_protect)])
def generate_game(
    body: GenerateGameRequest,
    user: User = Depends(auth.get_current_user),
) -> GameOut:
    data = education_ai.generate_game(body.age_band, body.game_type)
    return GameOut(**data)


@router.post("/generate/quiz", response_model=GenerateQuizOut, dependencies=[Depends(auth.csrf_protect)])
def generate_quiz(
    body: GenerateQuizRequest,
    user: User = Depends(auth.get_current_user),
) -> GenerateQuizOut:
    count = min(max(body.count, 3), 10)
    items = education_ai.generate_quiz(body.age_band, body.topic, count)
    return GenerateQuizOut(
        questions=items,
        llm_enabled=get_settings().enable_llm and (
            get_router().openrouter_available or get_router().ollama_available
        ),
    )


@router.get("/quiz", response_model=List[QuizQuestionOut])
def quiz_questions(age_band: Optional[str] = Query(None)) -> List[QuizQuestionOut]:
    items = _load("quiz_questions.json")
    if age_band:
        items = [q for q in items if q.get("age_band", "all") in (age_band, "all")]
    sample = random.sample(items, min(10, len(items)))
    return [
        QuizQuestionOut(id=q["id"], question=q["question"], options=q["options"])
        for q in sample
    ]


@router.post("/quiz/submit", response_model=QuizResultOut, dependencies=[Depends(auth.csrf_protect)])
def quiz_submit(
    body: QuizSubmitRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> QuizResultOut:
    items = {q["id"]: q for q in _load("quiz_questions.json")}
    feedback = []
    score = 0
    for qid, chosen in body.answers.items():
        q = items.get(qid)
        if not q:
            continue
        correct = q["correct"] == chosen
        if correct:
            score += 1
        feedback.append({
            "id": qid,
            "correct": correct,
            "explanation": q["explanation"],
        })
    total = len(feedback)
    percent = int(100 * score / total) if total else 0
    _record_quiz_event(session, user, score, total, percent)
    return QuizResultOut(score=score, total=total, percent=percent, feedback=feedback)


@router.post("/quiz/submit-dynamic", response_model=QuizResultOut, dependencies=[Depends(auth.csrf_protect)])
def quiz_submit_dynamic(
    body: DynamicQuizSubmitRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> QuizResultOut:
    """Score client-held dynamic quiz (AI/template generated)."""
    questions = {q["id"]: q for q in body.questions}
    answers = body.answers
    feedback = []
    score = 0
    for qid, chosen in answers.items():
        q = questions.get(qid)
        if not q:
            continue
        correct = q.get("correct") == chosen
        if correct:
            score += 1
        feedback.append({
            "id": qid,
            "correct": correct,
            "explanation": q.get("explanation", ""),
        })
    total = len(feedback)
    percent = int(100 * score / total) if total else 0
    _record_quiz_event(session, user, score, total, percent)
    return QuizResultOut(score=score, total=total, percent=percent, feedback=feedback)


@router.post("/game/complete", dependencies=[Depends(auth.csrf_protect)])
def game_complete(
    body: GameCompleteRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    hh = get_household(session, user)
    if hh:
        score_note = f" — scored {body.accuracy}%" if body.accuracy is not None else ""
        emit_event(
            session,
            household_id=hh.id,
            actor_id=user.id,
            event_type="game_played",
            summary=f"{user.name} completed a safety game: {body.title or body.game_id}{score_note}",
            payload={
                "game_id": body.game_id,
                "game_type": body.game_type,
                "title": body.title,
                "score": body.score,
                "accuracy": body.accuracy,
            },
        )
    return {"ok": True}


def _record_quiz_event(session: Session, user: User, score: int, total: int, percent: int) -> None:
    hh = get_household(session, user)
    if not hh:
        return
    emit_event(
        session,
        household_id=hh.id,
        actor_id=user.id,
        event_type="quiz_completed",
        summary=f"{user.name} scored {percent}% on a quiz ({score}/{total})",
        payload={"score": score, "total": total, "percent": percent},
    )
