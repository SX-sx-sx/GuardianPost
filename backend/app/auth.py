"""Cookie-session auth with double-submit CSRF protection.

Sessions are kept in-process (sufficient for a single-node demo/PoC). PINs are
stored as salted PBKDF2 hashes; raw PINs never touch the database.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import Cookie, Depends, Header, HTTPException, Response
from sqlmodel import Session, select

from app.db import engine, get_session
from app.models import User, UserSession

SESSION_COOKIE = "ls_session"
CSRF_COOKIE = "ls_csrf"
CSRF_HEADER = "x-csrf-token"

_PBKDF2_ROUNDS = 200_000


class _SessionRecord:
    __slots__ = ("user_id", "csrf")

    def __init__(self, user_id: int, csrf: str) -> None:
        self.user_id = user_id
        self.csrf = csrf


_sessions: Dict[str, _SessionRecord] = {}

# ── Simple in-process rate limiter (per-key sliding window) ──────────────────
_rate_attempts: Dict[str, List[float]] = defaultdict(list)
_RATE_WINDOW = 30    # 30-second window
_RATE_MAX = 10       # max attempts before lockout


def check_rate_limit(key: str) -> None:
    """Raise 429 if key has exceeded the max attempts in the sliding window."""
    now = time.time()
    bucket = _rate_attempts[key]
    _rate_attempts[key] = [t for t in bucket if now - t < _RATE_WINDOW]
    if len(_rate_attempts[key]) >= _RATE_MAX:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Please wait 30 seconds before trying again.",
        )
    _rate_attempts[key].append(now)
    # Periodically sweep the dict to prevent unbounded memory growth.
    if len(_rate_attempts) > 1000:
        cutoff = now - _RATE_WINDOW
        stale = [k for k, v in _rate_attempts.items() if not v or v[-1] < cutoff]
        for k in stale:
            del _rate_attempts[k]


def clear_rate_limit(key: str) -> None:
    """Clear the attempt bucket after a successful auth."""
    _rate_attempts.pop(key, None)


def hash_pin(pin: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt.encode("utf-8"), _PBKDF2_ROUNDS)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_pin(pin: str, stored: str) -> bool:
    try:
        algo, salt, _hex = stored.split("$", 2)
    except ValueError:
        return False
    if algo != "pbkdf2_sha256":
        return False
    candidate = hash_pin(pin, salt)
    return hmac.compare_digest(candidate, stored)


def create_session(response: Response, user_id: int) -> None:
    from app.config import get_settings
    secure = get_settings().cookie_secure
    token = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(24)
    _sessions[token] = _SessionRecord(user_id=user_id, csrf=csrf)
    # Persist to DB so sessions survive server restarts.
    with Session(engine) as db:
        db.add(UserSession(token_hash=hash_token(token), csrf=csrf, user_id=user_id))
        db.commit()
    response.set_cookie(
        SESSION_COOKIE, token, httponly=True, samesite="lax", secure=secure, path="/"
    )
    # CSRF cookie is readable by JS so the client can echo it back in a header.
    response.set_cookie(
        CSRF_COOKIE, csrf, httponly=False, samesite="lax", secure=secure, path="/"
    )


def destroy_session(response: Response, token: Optional[str]) -> None:
    if token:
        _sessions.pop(token, None)
        with Session(engine) as db:
            h = hash_token(token)
            record = db.exec(select(UserSession).where(UserSession.token_hash == h)).first()
            if record:
                db.delete(record)
                db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.delete_cookie(CSRF_COOKIE, path="/")


def current_user(
    session: Session,
    ls_session: Optional[str] = Cookie(default=None),
) -> User:
    user = try_current_user(session, ls_session)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


def try_current_user(session: Session, ls_session: Optional[str]) -> Optional[User]:
    """Return the session user, or None when there is no valid session."""
    record = _sessions.get(ls_session or "")
    if not record and ls_session:
        # Cache miss — look up in DB (e.g. after server restart).
        token_h = hash_token(ls_session)
        db_rec = session.exec(
            select(UserSession).where(
                UserSession.token_hash == token_h,
                UserSession.expires_at > datetime.now(timezone.utc),
            )
        ).first()
        if db_rec:
            record = _SessionRecord(user_id=db_rec.user_id, csrf=db_rec.csrf)
            _sessions[ls_session] = record  # repopulate in-memory cache
    if not record:
        return None
    user = session.get(User, record.user_id)
    if not user or not user.is_active:
        return None
    return user


def require_csrf(
    ls_session: Optional[str] = Cookie(default=None),
    x_csrf_token: Optional[str] = Header(default=None),
    session: Session = Depends(get_session),
) -> None:
    record = _sessions.get(ls_session or "")
    if not record and ls_session:
        # DB fallback after server restart.
        token_h = hash_token(ls_session)
        db_rec = session.exec(
            select(UserSession).where(
                UserSession.token_hash == token_h,
                UserSession.expires_at > datetime.now(timezone.utc),
            )
        ).first()
        if db_rec:
            record = _SessionRecord(user_id=db_rec.user_id, csrf=db_rec.csrf)
            _sessions[ls_session] = record
    if not record:
        raise HTTPException(status_code=401, detail="Not authenticated")
    if not x_csrf_token or not hmac.compare_digest(x_csrf_token, record.csrf):
        raise HTTPException(status_code=403, detail="Invalid CSRF token")


def invalidate_user_sessions(user_id: int) -> None:
    """Delete all sessions for a user (called on member delete or password reset)."""
    with Session(engine) as db:
        rows = db.exec(select(UserSession).where(UserSession.user_id == user_id)).all()
        for row in rows:
            db.delete(row)
        db.commit()
    stale = [tok for tok, rec in list(_sessions.items()) if rec.user_id == user_id]
    for tok in stale:
        _sessions.pop(tok, None)


def lookup_user_by_name(session: Session, name: str) -> Optional[User]:
    return session.exec(select(User).where(User.name == name)).first()


def lookup_user_by_email(session: Session, email: str) -> Optional[User]:
    return session.exec(select(User).where(User.email == email.strip().lower())).first()


def lookup_user_login(session: Session, login: str) -> Optional[User]:
    """Accept email or legacy display name."""
    login = login.strip()
    if "@" in login:
        return lookup_user_by_email(session, login)
    return lookup_user_by_name(session, login)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_password_reset(session: Session, user: User) -> str:
    import secrets
    from datetime import timedelta

    token = secrets.token_urlsafe(32)
    user.reset_token_hash = hash_token(token)
    user.reset_token_expires = datetime.now(timezone.utc) + timedelta(hours=1)
    session.add(user)
    session.commit()
    return token


def consume_password_reset(session: Session, token: str, new_password: str) -> bool:
    token_hash = hash_token(token)
    user = session.exec(
        select(User).where(User.reset_token_hash == token_hash)
    ).first()
    if not user or not user.reset_token_expires:
        return False
    if user.reset_token_expires < datetime.now(timezone.utc):
        return False
    user.pin_hash = hash_pin(new_password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    session.add(user)
    session.commit()
    invalidate_user_sessions(user.id)
    return True


# --- FastAPI dependencies --------------------------------------------------

def get_current_user(
    ls_session: Optional[str] = Cookie(default=None),
    session: Session = Depends(get_session),
) -> User:
    return current_user(session, ls_session)


def csrf_protect(
    ls_session: Optional[str] = Cookie(default=None),
    x_csrf_token: Optional[str] = Header(default=None),
    session: Session = Depends(get_session),
) -> None:
    require_csrf(ls_session, x_csrf_token, session)
