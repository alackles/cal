"""Request and response shapes.

Privacy rule (from the Phase 1 plan): responses are built field-by-field from
explicit schemas. Nothing serializes ORM relationship collections wholesale, so
per-viewer rows (tags, colors) can't leak by accident.
"""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints

from app import config
from app.models import AttendanceMode, Clock, Salience, Source

# A color as #RRGGBB.
Color = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]

# --- auth / me --------------------------------------------------------------


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    clock: Clock


class MeUpdate(BaseModel):
    """Your own account preferences. Only fields you send change."""

    model_config = ConfigDict(extra="forbid")
    clock: Clock | None = None


class CalendarOut(BaseModel):
    id: str
    name: str
    owner_user_id: int | None
    editable: bool  # by the requesting user


# --- events -----------------------------------------------------------------


class EventCreate(BaseModel):
    calendar_id: str
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    location: str | None = Field(default=None, max_length=500)
    start_time: AwareDatetime
    end_time: AwareDatetime
    all_day: bool = False
    timezone: str = Field(default_factory=lambda: config.DEFAULT_TIMEZONE)
    recurrence_rule: str | None = None
    attendance_mode: AttendanceMode = AttendanceMode.committed
    salience: Salience = Salience.fyi
    # Charlie's events: who's taking her (user ids). Empty = undecided.
    # Ignored, and stored empty, on any other calendar.
    takers: list[int] = Field(default_factory=list)
    reminder_minutes: list[int] = Field(default_factory=list)


class EventUpdate(BaseModel):
    """Edit the whole series ("All"). Only fields you send are changed."""

    calendar_id: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = None
    location: str | None = Field(default=None, max_length=500)
    start_time: AwareDatetime | None = None
    end_time: AwareDatetime | None = None
    all_day: bool | None = None
    timezone: str | None = None
    recurrence_rule: str | None = None
    attendance_mode: AttendanceMode | None = None
    salience: Salience | None = None
    takers: list[int] | None = None
    reminder_minutes: list[int] | None = None


class OccurrenceEdit(EventUpdate):
    """Edit one occurrence ("this") or it and everything after ("following").

    start_time/end_time are the occurrence's *new* times. With scope "this",
    only per-occurrence fields are allowed (no calendar, timezone, rule, or
    reminders).
    """

    scope: Literal["this", "following"]


class EventOut(BaseModel):
    """A series master (or one-off event) as stored."""

    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    calendar_id: str
    created_by: int
    title: str
    description: str | None
    location: str | None
    start_time: datetime
    end_time: datetime
    all_day: bool
    timezone: str
    recurrence_rule: str | None
    attendance_mode: AttendanceMode
    salience: Salience
    takers: list[int]
    reminder_minutes: list[int]
    source: Source
    created_at: datetime
    updated_at: datetime
    # Per-viewer, filled in by the route for the requesting user.
    tag_id: int | None = None  # which of *your* tags this event is in
    editable: bool = False  # whether *you* can edit it
    # A mirrored (Outlook) event whose salience and attendance *you* may set.
    adjustable: bool = False


class SplitOut(BaseModel):
    """Result of a "this and following" edit."""

    event: EventOut  # the series that now holds the edited occurrence onward
    split_from: uuid.UUID | None  # the original series, if it was split


class DisplayOut(BaseModel):
    """How the requesting user should draw one occurrence. Private to them."""

    color: str  # your tag's color if you tagged it, else your color for its calendar
    tag_id: int | None  # your own tag only, never your partner's
    # full: yours, or Charlie's when you're taking her. fyi / important: your
    # partner's by salience; fyi also for Charlie's when only your partner is
    # taking her. undecided: Charlie's with nobody taking her yet.
    treatment: Literal["full", "fyi", "important", "undecided"]
    dashed: bool  # background (a "maybe"), not committed
    editable: bool
    source_badge: bool  # mirrored from outside the app (Outlook)


class OccurrenceOut(BaseModel):
    """One occurrence in a date range: event fields + where this one falls."""

    event_id: uuid.UUID
    original_start: datetime  # with event_id, identifies this occurrence
    start: datetime
    end: datetime
    calendar_id: str
    created_by: int
    title: str
    description: str | None
    location: str | None
    all_day: bool
    timezone: str
    recurrence_rule: str | None
    recurring: bool
    is_exception: bool
    attendance_mode: AttendanceMode
    salience: Salience
    takers: list[int]
    reminder_minutes: list[int]
    source: Source
    display: DisplayOut


# --- tags and colors (private to each user) ---------------------------------


class TagCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    color: Color
    sort_order: int = 0


class TagUpdate(BaseModel):
    name: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
        | None
    ) = None
    color: Color | None = None
    sort_order: int | None = None


class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    color: str
    sort_order: int


class EventTagIn(BaseModel):
    tag_id: int | None  # null takes the event out of your tags


class EventTagOut(BaseModel):
    event_id: uuid.UUID
    tag_id: int | None


class MirroredUpdate(BaseModel):
    """What may change on a mirrored (Outlook) event: how it shows, for the whole series."""

    model_config = ConfigDict(extra="forbid")
    salience: Salience | None = None
    attendance_mode: AttendanceMode | None = None


class OutlookStatusOut(BaseModel):
    """How the Outlook mirror's last run went. All null if it has never run."""

    last_attempt_at: datetime | None = None
    last_success_at: datetime | None = None
    last_error: str | None = None
    event_count: int | None = None
    stale: bool = False  # it has run, but not succeeded in the last 30 minutes
