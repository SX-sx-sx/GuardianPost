"""Family phishing simulation drills."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app import auth
from app.db import get_session
from app.models import Simulation, User
from app.schemas import SendSimulationRequest, SimulationOut
from app.services.drill_templates import drill_message, drill_type_list
from app.services.household import emit_event, is_owner, list_members

router = APIRouter(prefix="/simulate", tags=["simulate"])


def _is_member(user: User) -> bool:
    return user.role in ("member", "senior")


@router.post("/send")
def send_simulation(
    body: SendSimulationRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> SimulationOut:
    if not is_owner(user):
        raise HTTPException(status_code=403, detail="Household owner only")
    senior_name = body.senior_name
    scam_type = body.scam_type
    member = auth.lookup_user_by_name(session, senior_name)
    if not member or not _is_member(member):
        raise HTTPException(status_code=404, detail="Family member not found")
    if member.household_id != user.household_id:
        raise HTTPException(status_code=403, detail="Member not in your household")
    valid_types = {t["id"] for t in drill_type_list()}
    if scam_type not in valid_types:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown drill type '{scam_type}'. Valid: {', '.join(sorted(valid_types))}",
        )
    message = drill_message(scam_type)
    if not message:
        raise HTTPException(status_code=500, detail="Could not generate drill message. Please try again.")
    sim = Simulation(
        family_id=user.id,
        senior_id=member.id,
        scam_type=scam_type,
        message=message,
        response="pending",
    )
    session.add(sim)
    session.commit()
    session.refresh(sim)
    return SimulationOut(
        id=sim.id,
        senior_name=member.name,
        scam_type=sim.scam_type,
        message=sim.message,
        response=sim.response,
        created_at=sim.created_at,
    )


@router.get("/pending", response_model=List[SimulationOut])
def pending_for_member(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[SimulationOut]:
    if not _is_member(user):
        return []
    rows = session.exec(
        select(Simulation)
        .where(Simulation.senior_id == user.id, Simulation.response == "pending")
        .order_by(Simulation.created_at.desc())
    ).all()
    return [
        SimulationOut(
            id=sim.id,
            senior_name=user.name,
            scam_type=sim.scam_type,
            message=sim.message,
            response=sim.response,
            created_at=sim.created_at,
        )
        for sim in rows
    ]


@router.post("/{simulation_id}/respond")
def respond_simulation(
    simulation_id: int,
    passed: bool,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> dict:
    sim = session.get(Simulation, simulation_id)
    if not sim or sim.senior_id != user.id:
        raise HTTPException(status_code=404, detail="Simulation not found")
    if sim.response != "pending":
        raise HTTPException(status_code=409, detail="This drill has already been answered.")
    sim.response = "passed" if passed else "failed"
    session.add(sim)
    session.commit()
    if user.household_id:
        emit_event(
            session,
            household_id=user.household_id,
            actor_id=user.id,
            event_type="drill_response",
            summary=f"{user.name} {'passed' if passed else 'failed'} a phishing drill",
            payload={"simulation_id": sim.id, "passed": passed, "scam_type": sim.scam_type},
        )
    return {"ok": True, "response": sim.response}


@router.get("/history", response_model=List[SimulationOut])
def simulation_history(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[SimulationOut]:
    if is_owner(user):
        rows = session.exec(
            select(Simulation).where(Simulation.family_id == user.id).order_by(Simulation.created_at.desc())
        ).all()
    else:
        rows = session.exec(
            select(Simulation).where(Simulation.senior_id == user.id).order_by(Simulation.created_at.desc())
        ).all()
    out = []
    for sim in rows:
        member = session.get(User, sim.senior_id)
        out.append(
            SimulationOut(
                id=sim.id,
                senior_name=member.name if member else "?",
                scam_type=sim.scam_type,
                message=sim.message,
                response=sim.response,
                created_at=sim.created_at,
            )
        )
    return out


@router.get("/types")
def list_drill_types(
    user: User = Depends(auth.get_current_user),
) -> list:
    if not is_owner(user):
        raise HTTPException(status_code=403, detail="Household owner only")
    return drill_type_list()


@router.get("/members")
def household_members_for_drills(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> list:
    if not is_owner(user):
        raise HTTPException(status_code=403, detail="Owner only")
    return [{"id": m.id, "name": m.name, "age_band": m.age_band} for m in list_members(session, user)]
