"""The Outlook mirror's status, for the "last updated" line (Phase 2, Step 2)."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter

from app.auth import CurrentUser
from app.db import SessionDep
from app.models import SyncStatus
from app.outlook import STATUS_KEY
from app.schemas import OutlookStatusOut

router = APIRouter(tags=["outlook"])

# The calendar warns when the mirror is this far behind (DECISIONS.md, 2026-12-19).
STALE_AFTER = timedelta(minutes=30)


@router.get("/outlook/status", response_model=OutlookStatusOut)
def outlook_status(user: CurrentUser, session: SessionDep) -> OutlookStatusOut:
    row = session.get(SyncStatus, STATUS_KEY)
    if row is None:
        return OutlookStatusOut()
    last_ok = row.last_success_at
    return OutlookStatusOut(
        last_attempt_at=row.last_attempt_at,
        last_success_at=last_ok,
        last_error=row.last_error,
        event_count=row.event_count,
        stale=last_ok is None or datetime.now(UTC) - last_ok > STALE_AFTER,
    )
