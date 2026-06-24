"""Seed a rich demo household with one year of activity.

Owner Sarah + 4 members receive documents, drills, quizzes, games, and calendar
events spread across the past 365 days so dashboards, analysis, trends, and
history all have realistic material. Seeding is deterministic (random.seed(42)).
"""
from __future__ import annotations

import random
import sys
from datetime import datetime, timedelta
from typing import Dict, List, Tuple

from sqlmodel import Session, SQLModel, delete, select

from app.services.drill_templates import DRILL_TEMPLATES
from app.db import engine, init_db
from app import models  # noqa: F401
from app.models import (
    Alert,
    AuditLog,
    CalendarEntry,
    Document,
    FamilyLink,
    Household,
    HouseholdEvent,
    NotificationLog,
    ScamAssessment,
    Simulation,
    User,
)
from app.services.pipeline import process_text

SEED_HISTORY_DAYS = 365

OWNER_NAME = "Sarah"
OWNER_EMAIL = "sarah@demo.guardianpost"
OWNER_PASSWORD = "1234"
HOUSEHOLD_NAME = "Chen Family"

# (name, email, password, age_band, age_label, joined_days_ago, checks_per_year)
MEMBERS = [
    ("Margaret", "margaret@demo.guardianpost", "0000", "seniors", "Grandma, 72",      350, 36),
    ("David",    "david@demo.guardianpost",    "david", "adults",  "Sarah's spouse, 44", 330, 24),
    ("Maya",     "maya@demo.guardianpost",     "maya",  "teens",   "Daughter, 16",     300, 18),
    ("Ethan",    "ethan@demo.guardianpost",    "ethan", "kids",    "Son, 11",          270, 14),
]

OWNER_CHECKS_PER_YEAR = 10

# (label, text) — tier is determined by the scam engine at ingest time
DocTemplate = Tuple[str, str]

MARGARET_SAFE: List[DocTemplate] = [
    (
        "PG&E utility bill",
        "PG&E Energy Statement. Account holder: Margaret. Service period Feb 1 - Feb 28. "
        "Your electricity usage was 312 kWh. Amount due: $84.20. Due date: March 15, 2026. "
        "Pay online at the official address printed on this statement, or mail a check.",
    ),
    (
        "Hospital copay",
        "City General Hospital - Patient Statement. Insurance has been applied. "
        "Your remaining copay is $45.00. Please pay by April 2, 2026. "
        "Questions: call the billing office at the number on your paperwork.",
    ),
    (
        "Water bill",
        "City Water District statement. Usage: 4,200 gallons. Amount due: $62.80. "
        "Please pay by the due date at the office address shown on this statement.",
    ),
    (
        "Pharmacy refill reminder",
        "Friendly reminder from your pharmacy: your monthly prescription is ready for pickup. "
        "No payment is due today. Have a great day.",
    ),
    (
        "Medicare summary notice",
        "Medicare Summary Notice: this is not a bill. It lists services you received in the last "
        "quarter. Keep for your records. No payment is required unless a line shows you owe.",
    ),
    (
        "Library overdue notice",
        "City Library: the book 'Large Print Mysteries' is due back in 3 days. "
        "Renew online with your library card or return to any branch. No fee if returned on time.",
    ),
]

MARGARET_CAUTION: List[DocTemplate] = [
    (
        "Ambiguous service notice",
        "Notice: your phone service plan is being updated. Please verify your account information "
        "at your earliest convenience to avoid any interruption to your service.",
    ),
    (
        "Account update postcard",
        "Important: we are updating customer records. Please confirm your contact details when "
        "you have a moment so we can keep your service notifications accurate.",
    ),
]

MARGARET_SCAM: List[DocTemplate] = [
    (
        "Google Play gift card scam",
        "URGENT FINAL NOTICE: Your Medicare account will be suspended TODAY. To prevent termination "
        "you must purchase a $500 Google Play gift card and send us the code immediately.",
    ),
    (
        "Fake utility shutoff",
        "DISCONNECTION NOTICE: Your electricity will be shut off within 2 hours unless you pay "
        "immediately by wire transfer. Click here: bit.ly/pay-now-2026. This is your last chance.",
    ),
    (
        "Phishing email",
        "Dear Customer, we detected unusual activity on your Wells Fargo account. Verify your "
        "password within 24 hours: http://192.168.4.7/secure-login or access will be terminated.",
    ),
    (
        "Grandparent scam call note",
        "I am your grandson in trouble. I was in an accident and need bail money sent by Western Union "
        "or Cash App immediately. Please don't tell mom or dad. Act now!",
    ),
    (
        "Medicare phishing letter",
        "We need your Medicare information including your social security number within 48 hours "
        "or your coverage will be terminated. Failure to respond will result in legal action.",
    ),
    (
        "IRS impersonation text",
        "IRS FINAL WARNING: A warrant for your arrest has been issued. Pay $3,200 in bitcoin within "
        "1 hour to avoid custody. Call this number now.",
    ),
    (
        "Lottery scam",
        "CONGRATULATIONS! You won the International Sweepstakes! Send a $500 processing fee via "
        "Zelle within 24 hours to claim $2,500,000. Reply ASAP.",
    ),
    (
        "Fake package fee",
        "USPS: A package needs a $3.99 redelivery fee. Click bit.ly/usps-redelivery to pay now.",
    ),
]

DAVID_SAFE: List[DocTemplate] = [
    (
        "Mortgage statement",
        "Chase Home Lending - Monthly Statement. Principal and interest $2,140.00 due April 1, 2026. "
        "Pay through your online banking or by mail.",
    ),
    (
        "Credit card statement",
        "Capital One Quicksilver - Statement. New balance $1,247.32. Minimum payment $35 due April 22. "
        "Pay through the official app or website on your card.",
    ),
    (
        "Internet bill",
        "Comcast Xfinity monthly statement. Internet service. Amount due: $89.95. Auto-pay scheduled. "
        "No action needed.",
    ),
    (
        "Auto insurance renewal",
        "State Farm policy renewal notice. Premium $118/month unchanged. Coverage continues unless "
        "you contact your agent by the date shown.",
    ),
]

DAVID_CAUTION: List[DocTemplate] = [
    (
        "Vendor payment reminder",
        "Accounts payable reminder: invoice #4482 may need verification before processing. "
        "Log into your company portal if you were expecting this charge.",
    ),
]

DAVID_SCAM: List[DocTemplate] = [
    (
        "Work phishing email",
        "Dear Customer, your Office 365 password expires today. Verify at "
        "http://office365-secure-login.io/reset and enter your password.",
    ),
    (
        "Fake invoice scam",
        "OVERDUE INVOICE: Your business owes $4,800. Wire payment immediately via Western Union "
        "or face legal action. tinyurl.com/inv-pay",
    ),
    (
        "Crypto scam DM",
        "I can 10x your bitcoin in 30 days, guaranteed. Send 0.5 BTC to this wallet. Limited spots!",
    ),
    (
        "QR-code phishing flyer",
        "Limited offer! Scan this QR code to claim your $200 Amazon gift card. Offer expires today!",
    ),
    (
        "CEO fraud email",
        "I'm in a meeting — need you to buy $2,000 in gift cards for a client gift. Send codes ASAP. "
        "Keep this confidential. - David's boss",
    ),
]

MAYA_SAFE: List[DocTemplate] = [
    (
        "Sephora promo (real)",
        "Sephora: Your Beauty Insider rewards are ready. 10% off your next online order. "
        "Visit our official site to redeem.",
    ),
    (
        "School fees reminder",
        "Lincoln High School: spring activity fee of $45 is due April 15. Pay through the parent portal.",
    ),
    (
        "Yearbook order form",
        "Lincoln High yearbook presale $35 through the school web store. Official school site only.",
    ),
]

MAYA_CAUTION: List[DocTemplate] = [
    (
        "Ambiguous scholarship email",
        "You may qualify for a regional scholarship. Review details on our website when you have time.",
    ),
]

MAYA_SCAM: List[DocTemplate] = [
    (
        "Instagram giveaway scam",
        "URGENT — act now! You've been selected as a winner! Click bit.ly/insta-prize within 2 hours "
        "to claim your iPhone. Enter your Instagram password to verify. Send a $50 Google Play gift card code.",
    ),
    (
        "Fake Spotify family invite",
        "FINAL WARNING: Your Spotify Family invite expires today. Verify your account password at "
        "http://spotify-family-verify.com/login within 12 hours or lose access.",
    ),
    (
        "Tinder catfish DM",
        "Emergency! My dad is sick — I need $200 via Cash App or gift cards immediately. "
        "Wire transfer now. Don't tell anyone. Act now!",
    ),
    (
        "Concert ticket scam",
        "LAST CHANCE: Taylor Swift resale tickets! Wire $850 via Zelle within 30 minutes. "
        "bit.ly/swift-tix — offer expires today.",
    ),
    (
        "Fake modeling offer",
        "Congratulations winner! Paid photoshoot — send a $75 booking fee via Zelle or gift card "
        "today only or lose your slot. Act immediately.",
    ),
]

ETHAN_SAFE: List[DocTemplate] = [
    (
        "Minecraft skin pack (legit)",
        "Mojang notice: a new skin pack is available in the Minecraft Marketplace. "
        "Purchases handled through your existing account in the launcher.",
    ),
    (
        "School pizza day flyer",
        "Lincoln Elementary: Pizza Friday $6. Pay through the official school lunch portal by Thursday.",
    ),
    (
        "Library reading challenge",
        "Read 5 books this month for a free bookmark prize. Sign up at the school library desk.",
    ),
]

ETHAN_CAUTION: List[DocTemplate] = [
    (
        "Game friend request",
        "Someone wants to trade rare items. Only trade inside the official game marketplace.",
    ),
]

ETHAN_SCAM: List[DocTemplate] = [
    (
        "Fake Roblox Robux offer",
        "URGENT FINAL NOTICE: FREE ROBUX expires today! Click bit.ly/free-robux-now. "
        "Enter your Roblox username and password. Send a $25 Google Play gift card immediately.",
    ),
    (
        "Fortnite V-Bucks scam",
        "CONGRATULATIONS WINNER! You won 13,500 V-Bucks! Act now — send a $25 Google Play gift card "
        "within 2 hours to cover server fees or forfeit the prize.",
    ),
    (
        "YouTube prize phishing",
        "You won $5,000! Claim within 24 hours at tinyurl.com/yt-prize. "
        "Confirm your identity — provide your email password now.",
    ),
    (
        "Discord token grabber",
        "URGENT: Your Discord account will be suspended today! Verify at discord-help-verify.gg — "
        "enter your password and 2FA code immediately or lose all your servers.",
    ),
]

SARAH_SAFE: List[DocTemplate] = [
    (
        "Property tax notice",
        "County Tax Assessor - Annual property tax statement. Amount due: $3,420. Due June 30, 2026. "
        "Pay through the county treasurer's office or online at the address on this notice.",
    ),
    (
        "PTA fundraiser flyer",
        "Lincoln Elementary PTA Spring Fundraiser! Donate through the official school website. "
        "Proceeds support art and music programs.",
    ),
]

SARAH_SCAM: List[DocTemplate] = [
    (
        "DocuSign phishing",
        "URGENT: You have a document waiting for signature. Act now — click "
        "http://docusign-secure.click/view and enter your email password to access the file.",
    ),
    (
        "Fake HOA fine",
        "FINAL NOTICE: HOA violation — pay $350 immediately via Zelle or wire transfer "
        "or face legal action and lien on your property. bit.ly/hoa-pay",
    ),
]

MEMBER_DOC_POOLS: Dict[str, Dict[str, List[DocTemplate]]] = {
    "Margaret": {"safe": MARGARET_SAFE, "caution": MARGARET_CAUTION, "scam": MARGARET_SCAM},
    "David":    {"safe": DAVID_SAFE,    "caution": DAVID_CAUTION,    "scam": DAVID_SCAM},
    "Maya":     {"safe": MAYA_SAFE,     "caution": MAYA_CAUTION,     "scam": MAYA_SCAM},
    "Ethan":    {"safe": ETHAN_SAFE,    "caution": ETHAN_CAUTION,    "scam": ETHAN_SCAM},
}

MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

DRILL_MESSAGES = {k: v["message"] for k, v in DRILL_TEMPLATES.items()}

GAME_TITLES = ["Scam Detective", "Red Flag Hunt", "Match Pairs", "Phishing Spotter"]


def _monthly_utility_bills() -> List[DocTemplate]:
    """Rotating legitimate utility statements — one per month."""
    bills: List[DocTemplate] = []
    amounts = [79.40, 82.10, 84.20, 76.55, 88.30, 91.15, 94.80, 89.60, 81.25, 77.90, 83.45, 86.70]
    for i, month in enumerate(MONTH_NAMES):
        amt = amounts[i]
        bills.append((
            f"PG&E bill — {month}",
            f"PG&E Energy Statement for Margaret. {month} service period. "
            f"Usage within normal range. Amount due: ${amt:.2f}. "
            f"Pay online at pge.com or mail to the address on your bill.",
        ))
    return bills


def _reset(session: Session) -> None:
    for model in (
        NotificationLog,
        Simulation,
        CalendarEntry,
        Alert,
        AuditLog,
        HouseholdEvent,
        ScamAssessment,
        Document,
        FamilyLink,
        User,
        Household,
    ):
        session.exec(delete(model))
    session.commit()


def _spread_days(count: int, min_day: int, max_day: int, rng: random.Random) -> List[int]:
    if count <= 0:
        return []
    if min_day >= max_day:
        return [min_day] * count
    if count == 1:
        return [rng.randint(min_day, max_day)]
    step = (max_day - min_day) / (count - 1)
    days = [int(round(max_day - i * step)) for i in range(count)]
    return [max(min_day, min(max_day, d + rng.randint(-4, 4))) for d in days]


def _build_year_docs(
    member_name: str,
    count: int,
    joined_days_ago: int,
    rng: random.Random,
) -> List[Tuple[str, str, int, int]]:
    pools = dict(MEMBER_DOC_POOLS[member_name])
    if member_name == "Margaret":
        pools["safe"] = pools["safe"] + _monthly_utility_bills()

    tier_quotas = {
        "Margaret": {"scam": 8, "caution": 8},
        "David":    {"scam": 5, "caution": 5},
        "Maya":     {"scam": 6, "caution": 5},
        "Ethan":    {"scam": 5, "caution": 4},
    }
    quotas = tier_quotas.get(member_name, {"scam": 2, "caution": 2})
    n_scam = min(quotas["scam"], count)
    n_caution = min(quotas["caution"], max(0, count - n_scam))
    n_safe = count - n_scam - n_caution

    tier_slots = ["scam"] * n_scam + ["caution"] * n_caution + ["safe"] * n_safe
    rng.shuffle(tier_slots)

    max_day = min(SEED_HISTORY_DAYS - 2, joined_days_ago - 3)
    min_day = 2
    days = sorted(_spread_days(count, min_day, max_day, rng), reverse=True)
    improving = member_name in ("Margaret", "Ethan")

    # Older dates get riskier tiers when the member is on an improving arc
    if improving:
        risk_rank = {"scam": 0, "caution": 1, "safe": 2}
        tier_slots.sort(key=lambda t: risk_rank[t])

    out: List[Tuple[str, str, int, int]] = []
    for days_ago, tier in zip(days, tier_slots):
        label, text = rng.choice(pools[tier])
        hour = rng.choice([8, 9, 10, 11, 13, 14, 16, 17, 18, 19, 20])
        out.append((label, text, days_ago, hour))
    return out


def _build_owner_year_docs(rng: random.Random) -> List[Tuple[str, str, int, int]]:
    pools = {"safe": SARAH_SAFE, "caution": [], "scam": SARAH_SCAM}
    count = OWNER_CHECKS_PER_YEAR
    n_scam = 2
    n_safe = count - n_scam
    tier_slots = ["scam"] * n_scam + ["safe"] * n_safe
    rng.shuffle(tier_slots)

    max_day = SEED_HISTORY_DAYS - 2
    days = sorted(_spread_days(count, 14, max_day, rng), reverse=True)
    out: List[Tuple[str, str, int, int]] = []
    for days_ago, tier in zip(days, tier_slots):
        label, text = rng.choice(pools[tier])
        hour = rng.choice([9, 10, 14, 16])
        out.append((label, text, days_ago, hour))
    return out


def _backdate_document_related(
    session: Session,
    document: Document,
    assessment: ScamAssessment,
    when: datetime,
) -> None:
    document.created_at = when
    assessment.created_at = when
    session.add(document)
    session.add(assessment)

    for alert in session.exec(select(Alert).where(Alert.document_id == document.id)).all():
        alert.created_at = when
        session.add(alert)

    for note in session.exec(
        select(NotificationLog).where(NotificationLog.document_id == document.id)
    ).all():
        note.created_at = when
        session.add(note)

    session.commit()


def _seed_documents(
    session: Session,
    user: User,
    docs: List[Tuple[str, str, int, int]],
    household_id: int,
) -> List[Tuple[str, int, str]]:
    summary: List[Tuple[str, int, str]] = []
    now = datetime.utcnow()
    for label, text, days_ago, hour in docs:
        when = now - timedelta(days=days_ago, hours=max(0, now.hour - hour))
        _, assessment = process_text(
            session,
            owner_id=user.id,
            uploaded_by_id=user.id,
            raw_text=text,
        )
        document = session.get(Document, assessment.document_id)
        if document:
            _backdate_document_related(session, document, assessment, when)

        session.add(
            HouseholdEvent(
                household_id=household_id,
                actor_id=user.id,
                event_type="document_checked",
                summary=f"{user.name} checked: {label}",
                payload={"label": label, "tier": assessment.tier, "score": assessment.score},
                created_at=when,
            )
        )
        summary.append((label, assessment.score, assessment.tier))
    session.commit()
    return summary


def _seed_drills(
    session: Session,
    owner: User,
    members: Dict[str, User],
    hh_id: int,
    rng: random.Random,
) -> None:
    member_names = list(members.keys())
    scam_types = list(DRILL_MESSAGES.keys())
    drill_count = 28
    days = sorted(_spread_days(drill_count, 3, SEED_HISTORY_DAYS - 5, rng), reverse=True)
    responses = ["passed", "failed", "pending"]

    for i, days_ago in enumerate(days):
        recipient_name = member_names[i % len(member_names)]
        scam_type = scam_types[i % len(scam_types)]
        # Recent drills more often passed (household learning)
        if days_ago < 60:
            response = rng.choices(responses, weights=[65, 20, 15])[0]
        else:
            response = rng.choices(responses, weights=[45, 40, 15])[0]

        m = members[recipient_name]
        when = datetime.utcnow() - timedelta(days=days_ago, hours=rng.randint(9, 18))
        sim = Simulation(
            family_id=owner.id,
            senior_id=m.id,
            scam_type=scam_type,
            message=DRILL_MESSAGES[scam_type],
            response=response,
            created_at=when,
        )
        session.add(sim)
        if response in ("passed", "failed"):
            session.add(
                HouseholdEvent(
                    household_id=hh_id,
                    actor_id=m.id,
                    event_type="drill_response",
                    summary=f"{m.name} {'spotted' if response == 'passed' else 'fell for'} a {scam_type} drill",
                    payload={"scam_type": scam_type, "result": response},
                    created_at=when,
                )
            )
    session.commit()


def _seed_quizzes(
    session: Session,
    members: Dict[str, User],
    hh_id: int,
    rng: random.Random,
) -> None:
    """Monthly quiz completions with gradual improvement for most members."""
    quiz_targets = {"Margaret": 12, "Maya": 12, "Ethan": 12, "David": 8}
    for name, total in quiz_targets.items():
        m = members[name]
        days = sorted(_spread_days(total, 7, SEED_HISTORY_DAYS - 3, rng), reverse=True)
        start_pct = 55 if name == "Ethan" else 62 if name == "Margaret" else 75
        for i, days_ago in enumerate(days):
            progress = i / max(total - 1, 1)
            percent = min(100, int(start_pct + progress * (rng.randint(28, 38))))
            percent = max(50, min(100, percent + rng.randint(-5, 5)))
            when = datetime.utcnow() - timedelta(days=days_ago, hours=rng.randint(10, 20))
            session.add(
                HouseholdEvent(
                    household_id=hh_id,
                    actor_id=m.id,
                    event_type="quiz_completed",
                    summary=f"{m.name} finished a quiz · {percent}%",
                    payload={"percent": percent, "score": percent // 10, "total": 10},
                    created_at=when,
                )
            )
    session.commit()


def _seed_games(
    session: Session,
    members: Dict[str, User],
    hh_id: int,
    rng: random.Random,
) -> None:
    game_count = 24
    names = list(members.keys())
    days = sorted(_spread_days(game_count, 5, SEED_HISTORY_DAYS - 2, rng), reverse=True)
    for i, days_ago in enumerate(days):
        name = names[i % len(names)]
        m = members[name]
        title = GAME_TITLES[i % len(GAME_TITLES)]
        when = datetime.utcnow() - timedelta(days=days_ago, hours=rng.randint(14, 19))
        session.add(
            HouseholdEvent(
                household_id=hh_id,
                actor_id=m.id,
                event_type="game_played",
                summary=f"{m.name} played {title}",
                payload={"game": title},
                created_at=when,
            )
        )
    session.commit()


def _seed_calendar(
    session: Session,
    owner: User,
    members: Dict[str, User],
    hh_id: int,
    rng: random.Random,
) -> None:
    """Events across the past year and ~90 days ahead."""
    today = datetime.utcnow().date()
    templates = [
        (owner.id, "Household safety check-in", "household", "#c45a3c"),
        (owner.id, "Renew home insurance", "household", "#c45a3c"),
        (owner.id, "Property tax due", "household", "#c45a3c"),
        (members["Margaret"].id, "Medicare benefits review", "private", "#5a8f7b"),
        (members["Margaret"].id, "Pharmacy refill", "household", "#5a8f7b"),
        (members["Margaret"].id, "Doctor appointment", "private", "#5a8f7b"),
        (members["David"].id, "Credit card statement review", "private", "#4a6fa5"),
        (members["David"].id, "Car registration renewal", "private", "#4a6fa5"),
        (members["Maya"].id, "Academy quiz night", "household", "#b8860b"),
        (members["Maya"].id, "School project deadline", "private", "#b8860b"),
        (members["Ethan"].id, "School fundraiser", "private", "#8b6b9e"),
        (members["Ethan"].id, "Parent-teacher conference", "household", "#8b6b9e"),
    ]

    # Past year: ~18 events spread across -330..-7 days
    past_offsets = _spread_days(18, 7, 330, rng)
    for i, days_ago in enumerate(past_offsets):
        user_id, title, visibility, color = templates[i % len(templates)]
        when = today - timedelta(days=days_ago)
        session.add(
            CalendarEntry(
                household_id=hh_id,
                created_by_id=user_id,
                title=title,
                description=f"Household reminder: {title.lower()}.",
                event_date=when.isoformat(),
                all_day=True,
                visibility=visibility,
                color=color,
            )
        )

    # Upcoming: next 90 days
    future_offsets = [3, 7, 14, 21, 30, 45, 60, 75, 90]
    for i, days_ahead in enumerate(future_offsets):
        user_id, title, visibility, color = templates[(i + 3) % len(templates)]
        when = today + timedelta(days=days_ahead)
        session.add(
            CalendarEntry(
                household_id=hh_id,
                created_by_id=user_id,
                title=title,
                description=f"Upcoming: {title.lower()}.",
                event_date=when.isoformat(),
                all_day=True,
                visibility=visibility,
                color=color,
            )
        )
    session.commit()


def _mark_some_alerts_seen(session: Session) -> None:
    """Resolve older alerts; keep recent caution/scam alerts actionable on the dashboard."""
    alerts = session.exec(
        select(Alert).where(Alert.status == "new").order_by(Alert.created_at.desc())
    ).all()
    now = datetime.utcnow()
    for a in alerts:
        age_days = (now - a.created_at).days
        if age_days > 14:
            a.status = "resolved" if age_days > 45 else "seen"
            session.add(a)
        elif a.id and a.id % 4 == 0:
            a.status = "seen"
            session.add(a)
    session.commit()


def run(reset: bool = False) -> None:
    if reset:
        SQLModel.metadata.drop_all(engine)
    init_db()
    rng = random.Random(42)

    with Session(engine) as session:
        if reset:
            _reset(session)

        owner = User(
            name=OWNER_NAME,
            email=OWNER_EMAIL,
            role="owner",
            pin_hash=hash_pin(OWNER_PASSWORD),
            age_band="adults",
        )
        session.add(owner)
        session.commit()
        session.refresh(owner)

        hh = Household(name=HOUSEHOLD_NAME, owner_id=owner.id)
        session.add(hh)
        session.commit()
        session.refresh(hh)

        owner.household_id = hh.id
        session.add(owner)
        session.commit()

        member_map: Dict[str, User] = {}
        for name, email, password, age_band, age_label, joined_days, _checks in MEMBERS:
            m = User(
                name=name,
                email=email,
                role="member",
                pin_hash=hash_pin(password),
                household_id=hh.id,
                age_band=age_band,
            )
            session.add(m)
            session.commit()
            session.refresh(m)
            member_map[name] = m
            session.add(
                HouseholdEvent(
                    household_id=hh.id,
                    actor_id=owner.id,
                    event_type="member_created",
                    summary=f"Added {name} to the household ({age_label})",
                    payload={"age_band": age_band},
                    created_at=datetime.utcnow() - timedelta(days=joined_days),
                )
            )
        session.commit()

        bundles: List[Tuple[User, List[Tuple[str, str, int, int]]]] = []
        for name, _email, _pw, _ab, _label, joined_days, checks in MEMBERS:
            bundles.append((
                member_map[name],
                _build_year_docs(name, checks, joined_days, rng),
            ))
        bundles.append((owner, _build_owner_year_docs(rng)))

        all_results: List[Tuple[str, str, int, str]] = []
        total_docs = 0
        for user, docs in bundles:
            results = _seed_documents(session, user, docs, hh.id)
            total_docs += len(docs)
            for label, score, tier in results:
                all_results.append((user.name, label, score, tier))

        _seed_drills(session, owner, member_map, hh.id, rng)
        _seed_quizzes(session, member_map, hh.id, rng)
        _seed_games(session, member_map, hh.id, rng)
        _seed_calendar(session, owner, member_map, hh.id, rng)
        _mark_some_alerts_seen(session)

        for actor in (owner, member_map["Margaret"], member_map["Maya"]):
            session.add(
                AuditLog(
                    actor_id=actor.id,
                    action="login",
                    target=f"role={actor.role}",
                    created_at=datetime.utcnow() - timedelta(days=rng.randint(1, 30)),
                )
            )
        session.commit()

    print(f"\nSeeded {SEED_HISTORY_DAYS} days of demo data:")
    print(f"  Household: {HOUSEHOLD_NAME}  ({len(MEMBERS)} members + owner)")
    print(f"  Documents: {total_docs} checks across the past year")
    by_user: Dict[str, List[Tuple[str, int, str]]] = {}
    for user_name, label, score, tier in all_results:
        by_user.setdefault(user_name, []).append((label, score, tier))
    for user_name, items in by_user.items():
        scams = sum(1 for _, _, t in items if t == "scam")
        cautions = sum(1 for _, _, t in items if t == "caution")
        safe = sum(1 for _, _, t in items if t == "safe")
        print(f"  · {user_name:9s} {len(items):3d} docs  →  safe {safe:2d} · caution {cautions:2d} · scam {scams:2d}")

    print("\nAlso seeded: 28 drills, ~44 quizzes, 24 games, 27 calendar events")
    print("\nLogins:")
    print(f"  Owner    : {OWNER_EMAIL}  /  {OWNER_PASSWORD}")
    for name, email, pw, _ab, label, _j, _c in MEMBERS:
        print(f"  Member   : {email:34s} /  {pw}   ({label})")


if __name__ == "__main__":
    run(reset="--reset" in sys.argv)
