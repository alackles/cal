"""Database tables.

Mental model (from DECISIONS.md): event *facts* are shared between both users;
event *presentation* (tags, calendar colors) is per-viewer and private. The
per-viewer tables are `tags`, `event_tags`, and `viewer_calendar_colors`; every
row in them carries a `user_id`, and nothing outside that user's own requests
should ever read them.
"""

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Salience(enum.StrEnum):
    """How much your partner needs to notice one of your events (two levels,
    DECISIONS.md 2026-12-18). Charlie's events ignore it: who's taking her
    (`takers`) decides how they look."""

    fyi = "fyi"
    important = "important"


class AttendanceMode(enum.StrEnum):
    committed = "committed"
    background = "background"


class Clock(enum.StrEnum):
    """How this user reads times: 2:00 PM or 14:00. A per-account preference."""

    h12 = "12h"
    h24 = "24h"


class Source(enum.StrEnum):
    app = "app"
    outlook = "outlook"  # read-only mirror from the published .ics feed (Phase 2)


def _str_enum(e: type[enum.StrEnum], name: str) -> Enum:
    # VARCHAR + CHECK rather than a native Postgres enum: native enums are a
    # pain to alter in migrations, and nothing here needs them.
    return Enum(
        e,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=16,
        values_callable=lambda cls: [m.value for m in cls],
    )


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    clock: Mapped[Clock] = mapped_column(
        _str_enum(Clock, "clock"), default=Clock.h12, server_default="12h"
    )


class Calendar(Base):
    """Three fixed rows: 'acacia', 'katie', 'charlie'. Null owner = shared."""

    __tablename__ = "calendars"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(64))
    owner_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))


class Event(TimestampMixin, Base):
    """A single event or the master of a recurring series.

    Times are stored as UTC instants. `timezone` says which wall clock the event
    lives on, so recurrence expansion can hold 9am at 9am across DST. All-day
    events store local midnight (in `timezone`) with an exclusive end.
    """

    __tablename__ = "events"
    __table_args__ = (UniqueConstraint("source", "external_uid"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    calendar_id: Mapped[str] = mapped_column(ForeignKey("calendars.id"), index=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(500))
    description: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(String(500))
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    all_day: Mapped[bool] = mapped_column(Boolean, default=False)
    timezone: Mapped[str] = mapped_column(String(64))
    recurrence_rule: Mapped[str | None] = mapped_column(Text)  # RRULE body, no "RRULE:" prefix
    attendance_mode: Mapped[AttendanceMode] = mapped_column(
        _str_enum(AttendanceMode, "attendance_mode"), default=AttendanceMode.committed
    )
    salience: Mapped[Salience] = mapped_column(
        _str_enum(Salience, "salience"), default=Salience.fyi
    )
    # Charlie's events only: ids of the users taking her. Empty = undecided.
    takers: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list, server_default="{}")
    reminder_minutes: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list)
    source: Mapped[Source] = mapped_column(_str_enum(Source, "source"), default=Source.app)
    # Stable ID from the external feed (the .ics UID), so tags survive re-polls.
    external_uid: Mapped[str | None] = mapped_column(String(500))


class EventException(Base):
    """One modified or cancelled occurrence of a recurring event.

    Identified by the occurrence's *original* start (UTC). Null override
    columns mean "same as the series". Promoting a background occurrence is an
    exception with attendance_mode=committed.
    """

    __tablename__ = "event_exceptions"
    __table_args__ = (UniqueConstraint("event_id", "original_start"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    original_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_cancelled: Mapped[bool] = mapped_column(Boolean, default=False)

    title: Mapped[str | None] = mapped_column(String(500))
    description: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(String(500))
    start_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    end_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    all_day: Mapped[bool | None] = mapped_column(Boolean)
    attendance_mode: Mapped[AttendanceMode | None] = mapped_column(
        _str_enum(AttendanceMode, "exc_attendance_mode")
    )
    salience: Mapped[Salience | None] = mapped_column(_str_enum(Salience, "exc_salience"))
    takers: Mapped[list[int] | None] = mapped_column(ARRAY(Integer))  # [] = nobody, this time


class Tag(Base):
    """A viewer's private bucket. Only its owner ever sees it."""

    __tablename__ = "tags"
    __table_args__ = (
        UniqueConstraint("user_id", "name"),
        # Lets event_tags reference (id, user_id) so the DB itself enforces
        # "you can only file an event under your own tag".
        UniqueConstraint("id", "user_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    color: Mapped[str] = mapped_column(String(16))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class EventTag(Base):
    """Which of the viewer's buckets an event (series) is in.

    Primary key (user_id, event_id) = at most one bucket per event per viewer.
    Keyed on the series, so it covers every recurrence by construction.
    """

    __tablename__ = "event_tags"
    __table_args__ = (
        ForeignKeyConstraint(
            ["tag_id", "user_id"], ["tags.id", "tags.user_id"], ondelete="CASCADE"
        ),
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    event_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), primary_key=True
    )
    tag_id: Mapped[int] = mapped_column(Integer)


class ViewerCalendarColor(Base):
    """The color a viewer sees a calendar's untagged events in. Private."""

    __tablename__ = "viewer_calendar_colors"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    calendar_id: Mapped[str] = mapped_column(ForeignKey("calendars.id"), primary_key=True)
    color: Mapped[str] = mapped_column(String(16))


class SyncStatus(Base):
    """How the last run of a feed mirror went. One row per feed ('outlook').

    Written by the mirror job (app/outlook.py), read for the "last updated" line.
    """

    __tablename__ = "sync_status"

    source: Mapped[str] = mapped_column(String(16), primary_key=True)
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)  # null after a success
    event_count: Mapped[int | None] = mapped_column(Integer)  # VEVENTs in the last good feed
