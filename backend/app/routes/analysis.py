"""Risk analysis endpoints — personal and household-wide."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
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
    return AnalysisOut(**analysis_svc.analysis_for_user(session, user))


@router.get("/user/{user_id}", response_model=AnalysisOut)
def member_analysis(
    user_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> AnalysisOut:
    return AnalysisOut(**analysis_svc.analysis_for_user(session, user, user_id))


@router.get("/household", response_model=HouseholdAnalysisOut)
def household_analysis(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> HouseholdAnalysisOut:
    return HouseholdAnalysisOut(**analysis_svc.household_analysis(session, user))
