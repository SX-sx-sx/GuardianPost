"""TTL cache for safety-profile (analysis) payloads.

Profiles are expensive to build (each runs an LLM inference, ~20-30s on a local
model). We cache the result per subject with a TTL and let a background warmer
regenerate entries as they expire, so the Analysis page is instant on open.

Read path (get_or_build):
  - fresh cache  -> return immediately
  - stale cache  -> return the stale copy immediately AND refresh in background
  - no cache     -> build synchronously, store, return

This guarantees a fast response once a profile has been built at least once,
while the warmer keeps frequently-used profiles fresh ahead of time.
"""
from __future__ import annotations

import logging
import threading
from datetime import timedelta
from typing import Any, Callable, Dict, Optional

from sqlmodel import Session, select

from app.config import get_settings
from app.db import engine
from app.models import AnalysisCache, _now

logger = logging.getLogger("guardianpost.analysis_cache")

# Serialize background rebuilds so we never run the same heavy job twice at once.
_inflight: set[str] = set()
_inflight_lock = threading.Lock()


def _ttl() -> timedelta:
    return timedelta(minutes=get_settings().analysis_cache_ttl_minutes)


def _read(session: Session, subject: str) -> Optional[AnalysisCache]:
    return session.exec(select(AnalysisCache).where(AnalysisCache.subject == subject)).first()


def _store(session: Session, subject: str, payload: Dict[str, Any]) -> AnalysisCache:
    now = _now()
    row = _read(session, subject)
    if row is None:
        row = AnalysisCache(subject=subject)
        session.add(row)
    row.payload = payload
    row.generated_at = now
    row.expires_at = now + _ttl()
    session.commit()
    session.refresh(row)
    return row


def _is_fresh(row: AnalysisCache) -> bool:
    exp = row.expires_at
    # tolerate naive datetimes coming back from SQLite
    if exp.tzinfo is None:
        from datetime import timezone
        exp = exp.replace(tzinfo=timezone.utc)
    return exp > _now()


def _build_in_background(subject: str, builder: Callable[[Session], Dict[str, Any]]) -> None:
    with _inflight_lock:
        if subject in _inflight:
            return
        _inflight.add(subject)

    def run() -> None:
        try:
            with Session(engine) as s:
                payload = builder(s)
                _store(s, subject, payload)
                logger.info("analysis_cache | refreshed %s", subject)
        except Exception as exc:  # never let a background failure crash anything
            logger.warning("analysis_cache | refresh failed for %s: %s", subject, exc)
        finally:
            with _inflight_lock:
                _inflight.discard(subject)

    threading.Thread(target=run, name=f"warm-{subject}", daemon=True).start()


def get_or_build(
    session: Session,
    subject: str,
    builder: Callable[[Session], Dict[str, Any]],
) -> Dict[str, Any]:
    """Return a cached payload, building synchronously only on a cold miss.
    A stale-but-present entry is returned immediately and refreshed in the
    background so the next open is fresh."""
    row = _read(session, subject)
    if row is not None:
        payload = dict(row.payload)
        payload["_cache"] = {
            "generated_at": (row.generated_at.isoformat() if row.generated_at else None),
            "fresh": _is_fresh(row),
        }
        if not _is_fresh(row):
            _build_in_background(subject, builder)
        return payload

    # cold miss — build synchronously so the user gets a result this request
    payload = builder(session)
    row = _store(session, subject, payload)
    out = dict(payload)
    out["_cache"] = {"generated_at": row.generated_at.isoformat(), "fresh": True}
    return out


def rebuild_now(
    session: Session,
    subject: str,
    builder: Callable[[Session], Dict[str, Any]],
) -> Dict[str, Any]:
    """Force a synchronous regeneration (manual refresh button)."""
    payload = builder(session)
    row = _store(session, subject, payload)
    out = dict(payload)
    out["_cache"] = {"generated_at": row.generated_at.isoformat(), "fresh": True}
    return out


def warm_expiring() -> int:
    """Regenerate cache entries that are expired or expiring soon.

    Called periodically by the background warmer. Only refreshes subjects that
    already exist in the cache (i.e. profiles someone has actually opened), so
    we don't generate work for users who never visit Analysis. Returns count.
    """
    from app.services import analysis as analysis_svc  # avoid circular import
    from app.models import User, Household

    settings = get_settings()
    soon = _now() + timedelta(minutes=settings.analysis_warm_interval_minutes)
    refreshed = 0
    with Session(engine) as s:
        rows = s.exec(select(AnalysisCache)).all()
        due = []
        for r in rows:
            exp = r.expires_at
            if exp.tzinfo is None:
                from datetime import timezone
                exp = exp.replace(tzinfo=timezone.utc)
            if exp <= soon:
                due.append(r.subject)

        for subject in due:
            try:
                kind, _, sid = subject.partition(":")
                sid_int = int(sid)
                if kind == "user":
                    user = s.get(User, sid_int)
                    if not user:
                        continue
                    payload = analysis_svc.build_user_analysis(s, user)
                elif kind == "household":
                    owner = s.exec(
                        select(User).where(User.household_id == sid_int, User.role.in_(["owner", "family"]))
                    ).first()
                    if not owner:
                        continue
                    payload = analysis_svc.household_analysis(s, owner)
                else:
                    continue
                _store(s, subject, payload)
                refreshed += 1
            except Exception as exc:
                logger.warning("analysis_cache | warm failed for %s: %s", subject, exc)
    if refreshed:
        logger.info("analysis_cache | warmed %d expiring profile(s)", refreshed)
    return refreshed
