"""Today's events for the TV: the "today" pane on Windowsill (alackles/tv, home-screen).

The TV isn't on the tailnet and cal listens on 127.0.0.1 only, so the TV can't ask cal
for anything. Instead this writes a small `cal.json` and pushes it onto the TV over adb,
the same route `town` and `nytl` use. Run every few minutes by `cal-tv.timer`, from the
production clone; it pushes only when the content changed.

The file lists today's and tomorrow's occurrences, each under the local day it falls on
(a multi-day event appears under each day). The page shows the entries for its own date
whose end hasn't passed, so it rolls over at midnight and drops finished events by
itself, between pushes. Labels are made here, in the household's zone.

    python -m app.tv            # build and push if changed
    python -m app.tv --print    # build and print; push nothing
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app import config, recurrence

# The whole household (Acacia, 2026-12-19). The TV has no viewer, so every event shows in full:
# no FYI fading, and no "who's taking Charlie".
CALENDARS = ("acacia", "katie", "charlie")
DAYS = 2  # today and tomorrow, so a missed push around midnight still shows the new day

TV_WEB = (
    Path.home() / "apps/tv/home-screen/web"
)  # Windowsill's page; its deploy.sh pushes all of it
TV_DEST = "/sdcard/Android/data/com.alackles.windowsill/files/web"


def clock(dt: datetime) -> str:
    """'2pm', '9:30am', '12pm': short enough for the pane, and Windowsill's clock is 12-hour."""
    h = dt.hour % 12 or 12
    return f"{h}{'' if dt.minute == 0 else f':{dt.minute:02d}'}{'am' if dt.hour < 12 else 'pm'}"


def entries(
    occurrences: list[tuple[str, recurrence.Occurrence]], first: date, days: int, tz: ZoneInfo
) -> list[dict]:
    """One entry per (occurrence, local day it overlaps), all-day first, then by start.

    Takes (calendar id, occurrence) pairs; the calendar becomes `who`, which the page turns
    into a small A, K, or star."""
    out = []
    for n in range(days):
        day = first + timedelta(days=n)
        lo = datetime.combine(day, time(), tz).astimezone(UTC)
        hi = datetime.combine(day + timedelta(days=1), time(), tz).astimezone(UTC)
        for who, occ in occurrences:
            if not (occ.start < hi and occ.end > lo):
                continue
            starts_today = occ.start >= lo
            out.append(
                {
                    "day": day.isoformat(),
                    "who": who,
                    "title": " ".join(occ.title.split()),
                    # A timed event that began on an earlier day has no start label; the page shows
                    # "now" for anything under way.
                    "time": "all day"
                    if occ.all_day
                    else clock(occ.start.astimezone(tz))
                    if starts_today
                    else "",
                    "all_day": occ.all_day,
                    "maybe": occ.attendance_mode == "background",
                    "start": int(occ.start.timestamp()),
                    "end": int(occ.end.timestamp()),
                }
            )
    out.sort(key=lambda e: (e["day"], not e["all_day"], e["start"], e["end"], e["title"]))
    return out


def build(now: datetime | None = None) -> dict:
    from sqlalchemy import or_, select

    from app.db import SessionLocal
    from app.models import Event, EventException

    tz = ZoneInfo(config.DEFAULT_TIMEZONE)
    today = (now or datetime.now(tz)).astimezone(tz).date()
    lo = datetime.combine(today, time(), tz).astimezone(UTC)
    hi = datetime.combine(today + timedelta(days=DAYS), time(), tz).astimezone(UTC)
    occurrences = []
    with SessionLocal() as session:
        events = session.scalars(
            select(Event).where(
                Event.calendar_id.in_(CALENDARS),
                Event.start_time < hi,
                or_(Event.recurrence_rule.is_not(None), Event.end_time >= lo),
            )
        ).all()
        for ev in events:
            exceptions = []
            if ev.recurrence_rule:
                exceptions = list(
                    session.scalars(select(EventException).where(EventException.event_id == ev.id))
                )
            occurrences += [(ev.calendar_id, o) for o in recurrence.expand(ev, exceptions, lo, hi)]
    return {"date": today.isoformat(), "events": entries(occurrences, today, DAYS, tz)}


def _adb_env() -> tuple[str, dict] | None:
    adb = shutil.which("adb") or str(Path.home() / ".local/bin/adb")
    env = dict(os.environ)
    if not env.get("ANDROID_SERIAL"):
        devices = subprocess.run(
            [adb, "devices"], capture_output=True, text=True, timeout=30
        ).stdout
        serials = [
            line.split()[0] for line in devices.splitlines()[1:] if line.strip().endswith("device")
        ]
        if not serials:
            return None
        env["ANDROID_SERIAL"] = serials[0]
    return adb, env


def push(text: str) -> bool:
    """Push onto the TV, then keep a copy in Windowsill's web/ (so a later deploy carries the
    latest, and so the next run can tell nothing changed). False if the TV isn't connected."""
    found = _adb_env()
    if found is None:
        return False
    adb, env = found
    TV_WEB.mkdir(parents=True, exist_ok=True)
    staged = TV_WEB / "cal.json.new"
    staged.write_text(text)
    # Push beside it, then rename, so the page never reads half a file.
    subprocess.run(
        [adb, "push", "-q", str(staged), f"{TV_DEST}/cal.json.new"], check=True, env=env, timeout=60
    )
    subprocess.run(
        [adb, "shell", f"mv {TV_DEST}/cal.json.new {TV_DEST}/cal.json"],
        check=True,
        env=env,
        timeout=60,
    )
    staged.replace(TV_WEB / "cal.json")
    return True


def main() -> None:
    ap = argparse.ArgumentParser(description="Push today's events to Windowsill on the TV.")
    ap.add_argument("--print", action="store_true", help="print the file; push nothing")
    args = ap.parse_args()
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if args.print:
        print(text, end="")
        return
    current = TV_WEB / "cal.json"
    if current.exists() and current.read_text() == text:
        return
    if not push(text):
        # The TV may simply be off the network; the next run tries again.
        print("tv: the TV isn't connected (adb devices lists nothing); will retry")
        return
    # Counts only: titles are real calendar data and stay out of the journal.
    print(f"tv: pushed {len(json.loads(text)['events'])} entries")


if __name__ == "__main__":
    sys.exit(main())
