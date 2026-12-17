"""Private presentation: your tags, which events you've filed under them, and
your colors for the three calendars. Paths are relative to /api.

Everything here reads and writes the requesting user's own rows only. Another
user's tag looks exactly like a tag that doesn't exist (404), so the API never
even confirms that your partner's tag ids exist.
"""

import uuid

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.auth import CurrentUser
from app.db import SessionDep
from app.display import calendar_colors
from app.models import Calendar, Event, EventTag, Tag, User, ViewerCalendarColor
from app.schemas import Color, EventTagIn, EventTagOut, TagCreate, TagOut, TagUpdate

router = APIRouter()


def _own_tag(session: Session, user: User, tag_id: int) -> Tag:
    tag = session.get(Tag, tag_id)
    if tag is None or tag.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such tag")
    return tag


def _name_taken(session: Session, user: User, name: str, except_id: int | None = None) -> bool:
    q = select(Tag.id).where(Tag.user_id == user.id, func.lower(Tag.name) == name.lower())
    if except_id is not None:
        q = q.where(Tag.id != except_id)
    return session.scalar(q) is not None


# --- tags -------------------------------------------------------------------


@router.get("/tags", response_model=list[TagOut], tags=["tags"])
def list_tags(user: CurrentUser, session: SessionDep) -> list[Tag]:
    """Your tags, in your order."""
    return list(
        session.scalars(
            select(Tag).where(Tag.user_id == user.id).order_by(Tag.sort_order, Tag.name)
        )
    )


@router.post("/tags", response_model=TagOut, status_code=status.HTTP_201_CREATED, tags=["tags"])
def create_tag(body: TagCreate, user: CurrentUser, session: SessionDep) -> Tag:
    if _name_taken(session, user, body.name):
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"You already have a tag called {body.name!r}"
        )
    tag = Tag(user_id=user.id, **body.model_dump())
    session.add(tag)
    session.commit()
    return tag


@router.patch("/tags/{tag_id}", response_model=TagOut, tags=["tags"])
def update_tag(tag_id: int, body: TagUpdate, user: CurrentUser, session: SessionDep) -> Tag:
    tag = _own_tag(session, user, tag_id)
    data = body.model_dump(exclude_unset=True)
    for key in ("name", "color", "sort_order"):
        if key in data and data[key] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"{key} can't be null")
    if "name" in data and _name_taken(session, user, data["name"], except_id=tag.id):
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"You already have a tag called {data['name']!r}"
        )
    for key, value in data.items():
        setattr(tag, key, value)
    session.commit()
    return tag


@router.delete("/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["tags"])
def delete_tag(tag_id: int, user: CurrentUser, session: SessionDep) -> Response:
    """Delete the tag. Events filed under it go back to their calendar color."""
    session.delete(_own_tag(session, user, tag_id))
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/events/{event_id}/tag", response_model=EventTagOut, tags=["tags"])
def set_event_tag(
    event_id: uuid.UUID, body: EventTagIn, user: CurrentUser, session: SessionDep
) -> EventTagOut:
    """File an event (the whole series) under one of your tags, or `null` to unfile it.

    Works on any event you can see, your partner's and Outlook's included: it
    changes only your own view. An event is in at most one of your tags.
    """
    if session.get(Event, event_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such event")
    row = session.get(EventTag, (user.id, event_id))
    if body.tag_id is None:
        if row is not None:
            session.delete(row)
    else:
        _own_tag(session, user, body.tag_id)
        if row is None:
            session.add(EventTag(user_id=user.id, event_id=event_id, tag_id=body.tag_id))
        else:
            row.tag_id = body.tag_id
    session.commit()
    return EventTagOut(event_id=event_id, tag_id=body.tag_id)


# --- calendar colors --------------------------------------------------------


def _colors(session: Session, user: User) -> dict[str, str]:
    return calendar_colors(session, user, list(session.scalars(select(Calendar.id))))


@router.get("/me/calendar-colors", response_model=dict[str, str], tags=["calendars"])
def get_calendar_colors(user: CurrentUser, session: SessionDep) -> dict[str, str]:
    """Your color for each calendar: the fill for events you haven't tagged."""
    return _colors(session, user)


@router.put("/me/calendar-colors", response_model=dict[str, str], tags=["calendars"])
def set_calendar_colors(
    body: dict[str, Color], user: CurrentUser, session: SessionDep
) -> dict[str, str]:
    """Change any of your calendar colors, e.g. `{"charlie": "#C9A24D"}`."""
    known = set(session.scalars(select(Calendar.id)))
    if unknown := sorted(set(body) - known):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"No such calendar: {', '.join(unknown)}"
        )
    session.execute(
        delete(ViewerCalendarColor).where(
            ViewerCalendarColor.user_id == user.id, ViewerCalendarColor.calendar_id.in_(body)
        )
    )
    session.add_all(
        ViewerCalendarColor(user_id=user.id, calendar_id=c, color=color)
        for c, color in body.items()
    )
    session.commit()
    return _colors(session, user)
