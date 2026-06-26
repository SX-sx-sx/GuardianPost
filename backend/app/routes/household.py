"""Household admin: members CRUD, aggregated overview."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app import auth
from app.db import get_session
from app.models import User
from app.schemas import (
    CreateMemberRequest,
    HouseholdOverviewOut,
    MemberOut,
    ResetMemberPasswordRequest,
)
from app.services import household
from app.services.household import is_owner

router = APIRouter(prefix="/household", tags=["household"])


def require_owner(user: User = Depends(auth.get_current_user)) -> User:
    """Declarative owner gate — runs in the dependency layer so non-owners get
    a clean 403 (rather than leaking body-validation 422s) before the handler."""
    if not is_owner(user):
        raise HTTPException(status_code=403, detail="Household owners only")
    return user


@router.get("/overview", response_model=HouseholdOverviewOut)
def overview(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> HouseholdOverviewOut:
    if not is_owner(user):
        raise HTTPException(status_code=403, detail="Household owners only")
    return HouseholdOverviewOut(**household.household_overview(session, user))


@router.get("/members", response_model=List[MemberOut])
def members(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[MemberOut]:
    if not is_owner(user):
        raise HTTPException(status_code=403, detail="Household owners only")
    rows = household.list_members(session, user)
    return [
        MemberOut(
            id=m.id,
            name=m.name,
            email=m.email,
            age_band=m.age_band,
            is_active=m.is_active,
            created_at=m.created_at,
        )
        for m in rows
    ]


@router.post(
    "/members",
    response_model=MemberOut,
    dependencies=[Depends(auth.csrf_protect), Depends(require_owner)],
)
def create_member(
    body: CreateMemberRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> MemberOut:
    m = household.create_member(
        session,
        user,
        name=body.name,
        email=body.email,
        password=body.password,
        age_band=body.age_band,
    )
    return MemberOut(
        id=m.id,
        name=m.name,
        email=m.email,
        age_band=m.age_band,
        is_active=m.is_active,
        created_at=m.created_at,
    )


@router.delete("/members/{member_id}", dependencies=[Depends(auth.csrf_protect)])
def remove_member(
    member_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    household.delete_member(session, user, member_id)
    return {"ok": True}


@router.post("/members/{member_id}/reset-password", dependencies=[Depends(auth.csrf_protect)])
def reset_password(
    member_id: int,
    body: ResetMemberPasswordRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    if len(body.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    if len(body.new_password) > 128:
        raise HTTPException(status_code=400, detail="Password must be 128 characters or fewer")
    household.reset_member_password(session, user, member_id, body.new_password)
    return {"ok": True, "message": "Password reset for family member."}
