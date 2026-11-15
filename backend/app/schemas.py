"""Request and response shapes.

Privacy rule (from the Phase 1 plan): responses are built field-by-field from
explicit schemas. Nothing serializes ORM relationship collections wholesale, so
per-viewer rows (tags, colors) can't leak by accident.
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app import config
from app.models import AttendanceMode, Salience, Source

# --- auth / me --------------------------------------------------------------


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str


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
    salience: Salience = Salience.aware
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
    reminder_minutes: list[int]
    source: Source
    created_at: datetime
    updated_at: datetime


class SplitOut(BaseModel):
    """Result of a "this and following" edit."""

    event: EventOut  # the series that now holds the edited occurrence onward
    split_from: uuid.UUID | None  # the original series, if it was split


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
    reminder_minutes: list[int]
    source: Source
