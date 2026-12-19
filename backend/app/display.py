"""Per-viewer presentation: how one user sees one occurrence.

Event *facts* are shared; event *presentation* is private (DESIGN.md). The
display block is computed from the event's shared fields plus the viewer's own
rows only: their tags, which of their tags each event is filed under, and their
calendar colors. Nothing here reads another user's tags or colors, and
`load_viewer` filters every per-viewer query by the viewer's id.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    AttendanceMode,
    Calendar,
    Event,
    EventTag,
    Salience,
    Source,
    Tag,
    User,
    ViewerCalendarColor,
)
from app.permissions import owner_allows
from app.schemas import DisplayOut

# Starting colors for each viewer's three calendars (warm, muted). Each viewer
# can change their own in Settings. Real palette work is Phase 6.
DEFAULT_COLORS = {
    "acacia": "#B5735A",  # terracotta
    "katie": "#6F8F72",  # sage
    "charlie": "#C9A24D",  # ochre
}
FALLBACK_COLOR = "#9A9088"  # warm grey, for a calendar with no color row at all


@dataclass
class Viewer:
    user_id: int
    owners: dict[str, int | None]  # calendar id -> owner (None = shared)
    colors: dict[str, str]  # calendar id -> this viewer's color
    tag_colors: dict[int, str]  # this viewer's tag id -> color
    filed: dict[uuid.UUID, int]  # event id -> this viewer's tag id


def calendar_colors(session: Session, user: User, calendar_ids: list[str]) -> dict[str, str]:
    """The viewer's color for each calendar: their own choice, else the default."""
    chosen = {
        row.calendar_id: row.color
        for row in session.scalars(
            select(ViewerCalendarColor).where(ViewerCalendarColor.user_id == user.id)
        )
    }
    return {c: chosen.get(c) or DEFAULT_COLORS.get(c, FALLBACK_COLOR) for c in calendar_ids}


def load_viewer(session: Session, user: User, event_ids: list[uuid.UUID] | None = None) -> Viewer:
    """Everything needed to present events to `user`, in four small queries.

    Pass `event_ids` to load tag filings for just those events.
    """
    owners = {c.id: c.owner_user_id for c in session.scalars(select(Calendar))}
    colors = calendar_colors(session, user, list(owners))
    tag_colors = {t.id: t.color for t in session.scalars(select(Tag).where(Tag.user_id == user.id))}
    filed_q = select(EventTag).where(EventTag.user_id == user.id)
    if event_ids is not None:
        filed_q = filed_q.where(EventTag.event_id.in_(event_ids))
    filed = {row.event_id: row.tag_id for row in session.scalars(filed_q)}
    return Viewer(user.id, owners, colors, tag_colors, filed)


def treatment(viewer: Viewer, calendar_id: str, salience: Salience | str, takers: list[int]) -> str:
    """How an occurrence looks to this viewer (DECISIONS.md, 2026-12-18).

    Your own calendar: always 'full'. Your partner's: its salience, 'fyi' or
    'important'. Charlie's (the shared calendar) ignores salience and goes by
    who's taking her: 'full' if you are (alone or both), 'fyi' if only your
    partner is, 'undecided' if nobody is yet.
    """
    owner = viewer.owners.get(calendar_id, -1)
    if owner is None:  # shared: Charlie's
        if viewer.user_id in takers:
            return "full"
        return "fyi" if takers else "undecided"
    if owner_allows(owner, viewer.user_id):
        return "full"
    return str(salience)


def editable(viewer: Viewer, event: Event) -> bool:
    return event.source == Source.app and owner_allows(
        viewer.owners.get(event.calendar_id, -1), viewer.user_id
    )


def adjustable(viewer: Viewer, event: Event) -> bool:
    """A mirrored event whose salience and attendance this viewer may set."""
    return event.source != Source.app and owner_allows(
        viewer.owners.get(event.calendar_id, -1), viewer.user_id
    )


def display(
    viewer: Viewer,
    event: Event,
    *,
    salience: Salience | str,
    attendance_mode: AttendanceMode | str,
    takers: list[int],
) -> DisplayOut:
    """The display block for one occurrence.

    `salience`, `attendance_mode`, and `takers` are the occurrence's own (an
    exception can override them), not necessarily the series'.
    """
    tag_id = viewer.filed.get(event.id)
    color = viewer.tag_colors.get(tag_id) if tag_id is not None else None
    return DisplayOut(
        color=color or viewer.colors.get(event.calendar_id, FALLBACK_COLOR),
        tag_id=tag_id,
        treatment=treatment(viewer, event.calendar_id, salience, takers),
        dashed=str(attendance_mode) == AttendanceMode.background,
        editable=editable(viewer, event),
        source_badge=event.source != Source.app,
    )
