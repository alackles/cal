"""Who can change what.

Both users *see* everything on all three calendars. Each user can *edit* their
own calendar and Charlie's (shared, owner = null). The partner's calendar is
read-only, and so is anything mirrored from outside (source != app).
Private presentation (tags, colors) is separate: anyone can tag any visible
event in their own view. That's handled in the tag routes, not here.
"""

from sqlalchemy.orm import Session

from app.models import Calendar, Event, Source, User


def owner_allows(owner_user_id: int | None, user_id: int) -> bool:
    """The rule itself: your own calendar, or the shared one (no owner)."""
    return owner_user_id is None or owner_user_id == user_id


def can_edit_calendar(session: Session, user: User, calendar_id: str) -> bool:
    cal = session.get(Calendar, calendar_id)
    return cal is not None and owner_allows(cal.owner_user_id, user.id)


def can_edit_event(session: Session, user: User, event: Event) -> bool:
    return event.source == Source.app and can_edit_calendar(session, user, event.calendar_id)
