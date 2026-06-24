"""Authentication: sign up, sign in, forgot/reset password, session."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from sqlmodel import Session

from app import auth
from app.auth import check_rate_limit, clear_rate_limit
from app.config import get_settings
from app.db import get_session
from app.models import Household, NotificationLog, User
from app.schemas import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    SignupRequest,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _user_out(user: User) -> UserOut:
    role = user.role
    if role == "family":
        role = "owner"
    elif role == "senior":
        role = "member"
    return UserOut(
        id=user.id,
        name=user.name,
        role=role,
        email=user.email or "",
        household_id=user.household_id,
        age_band=user.age_band or "adults",
    )


def _validate_password(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    if len(password) > 128:
        raise HTTPException(status_code=400, detail="Password must be 128 characters or fewer")


@router.post("/signup", response_model=UserOut)
def signup(
    payload: SignupRequest,
    request: Request,
    response: Response,
    session: Session = Depends(get_session),
) -> UserOut:
    email = payload.email.strip().lower()
    check_rate_limit(f"signup:{request.client.host}")
    check_rate_limit(f"signup_email:{email}")
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email required")
    _validate_password(payload.password)
    if auth.lookup_user_by_email(session, email):
        raise HTTPException(status_code=409, detail="Email already registered")

    owner = User(
        name=payload.name.strip(),
        email=email,
        role="owner",
        pin_hash=auth.hash_pin(payload.password),
        age_band="adults",
    )
    session.add(owner)
    session.flush()  # assign owner.id without committing

    hh = Household(name=payload.household_name.strip() or "My household", owner_id=owner.id)
    session.add(hh)
    session.flush()  # assign hh.id without committing

    owner.household_id = hh.id
    session.add(owner)
    session.commit()
    session.refresh(owner)

    auth.create_session(response, owner.id)
    return _user_out(owner)


@router.post("/login", response_model=UserOut)
def login(payload: LoginRequest, request: Request, response: Response, session: Session = Depends(get_session)) -> UserOut:
    # Rate-limit by IP (secondary — prevents distributed enumeration)
    check_rate_limit(f"login_ip:{request.client.host}")
    # existing rate limit by identifier
    rl_key = payload.email.strip().lower() or payload.name.strip().lower()
    if rl_key:
        check_rate_limit(rl_key)

    # Email + password (preferred)
    if payload.email.strip():
        user = auth.lookup_user_by_email(session, payload.email.strip().lower())
        secret = payload.password or payload.pin
    else:
        user = auth.lookup_user_login(session, payload.name)
        secret = payload.pin or payload.password

    if not user or not user.is_active or not auth.verify_pin(secret, user.pin_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    if rl_key:
        clear_rate_limit(rl_key)
    auth.create_session(response, user.id)
    return _user_out(user)


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    session: Session = Depends(get_session),
) -> dict:
    """Industry pattern: always return success; send reset link if account exists."""
    settings = get_settings()
    email = payload.email.strip().lower()
    check_rate_limit(f"forgot:{email}")
    user = auth.lookup_user_by_email(session, email)
    reset_url = None
    if user and user.is_active:
        token = auth.create_password_reset(session, user)
        reset_url = f"{settings.base_url}/reset-password?token={token}"
        session.add(
            NotificationLog(
                recipient_id=user.id,
                channel="email",
                subject="GuardianPost password reset",
                body=f"Reset your password: {reset_url}\n\nLink expires in 1 hour.",
            )
        )
        session.commit()

    out: dict = {"ok": True, "message": "If that email exists, reset instructions were sent."}
    # Demo/dev: expose token so judges can test without real email
    if settings.demo_expose_reset_token and reset_url:
        out["demo_reset_url"] = reset_url
    return out


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    session: Session = Depends(get_session),
) -> dict:
    _validate_password(payload.new_password)
    if not auth.consume_password_reset(session, payload.token, payload.new_password):
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")
    return {"ok": True, "message": "Password updated. You can sign in now."}


@router.post("/change-password", dependencies=[Depends(auth.csrf_protect)])
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    _validate_password(payload.new_password)
    if not auth.verify_pin(payload.current_password, user.pin_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.pin_hash = auth.hash_pin(payload.new_password)
    session.add(user)
    session.commit()
    return {"ok": True, "message": "Password updated."}


@router.post("/logout", dependencies=[Depends(auth.csrf_protect)])
def logout(response: Response, ls_session: Optional[str] = Cookie(default=None)) -> dict:
    auth.destroy_session(response, ls_session)
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(
    ls_session: Optional[str] = Cookie(default=None),
    session: Session = Depends(get_session),
) -> UserOut:
    user = auth.try_current_user(session, ls_session)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return _user_out(user)
