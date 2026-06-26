"""Risk analysis endpoints — personal and household-wide (TTL-cached)."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app import auth
from app.db import get_session
from app.models import User
from app.schemas import AnalysisOut, HouseholdAnalysisOut
from app.services import analysis as analysis_svc

router = APIRouter(prefix="/analysis", tags=["analysis"])


@router.get("/me", response_model=AnalysisOut)
def my_analysis(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> AnalysisOut:
    return AnalysisOut(**analysis_svc.cached_user_analysis(session, user))


@router.post("/me/refresh", response_model=AnalysisOut, dependencies=[Depends(auth.csrf_protect)])
def refresh_my_analysis(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> AnalysisOut:
    return AnalysisOut(**analysis_svc.cached_user_analysis(session, user, force=True))


@router.get("/user/{user_id}", response_model=AnalysisOut)
def member_analysis(
    user_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> AnalysisOut:
    return AnalysisOut(**analysis_svc.cached_user_analysis(session, user, user_id))


@router.post("/user/{user_id}/refresh", response_model=AnalysisOut, dependencies=[Depends(auth.csrf_protect)])
def refresh_member_analysis(
    user_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> AnalysisOut:
    return AnalysisOut(**analysis_svc.cached_user_analysis(session, user, user_id, force=True))


@router.get("/household", response_model=HouseholdAnalysisOut)
def household_analysis(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> HouseholdAnalysisOut:
    return HouseholdAnalysisOut(**analysis_svc.cached_household_analysis(session, user))


@router.post("/household/refresh", response_model=HouseholdAnalysisOut, dependencies=[Depends(auth.csrf_protect)])
def refresh_household_analysis(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> HouseholdAnalysisOut:
    return HouseholdAnalysisOut(**analysis_svc.cached_household_analysis(session, user, force=True))
