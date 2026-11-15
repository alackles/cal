"""Create the household: two users, three calendars, default calendar colors.

    python -m app.seed                    # first run: prompts for emails + passwords
    python -m app.seed --reset-passwords  # prompts for new passwords

Safe to re-run. Existing users are left alone unless --reset-passwords is given.
"""

import argparse
import getpass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db import SessionLocal
from app.models import Calendar, User, ViewerCalendarColor

# The household, hardcoded on purpose (see CLAUDE.md: two users, forever).
USERS = [("acacia", "Acacia"), ("katie", "Katie")]
CALENDARS = [
    ("acacia", "Acacia", "acacia"),
    ("katie", "Katie", "katie"),
    ("charlie", "Charlie", None),
]

# Placeholder warm/muted palette; each viewer can change their own in Settings.
# Real palette work is Phase 6.
DEFAULT_COLORS = {
    "acacia": "#B5735A",  # terracotta
    "katie": "#6F8F72",  # sage
    "charlie": "#C9A24D",  # ochre
}


def _prompt_password(name: str) -> str:
    while True:
        pw = getpass.getpass(f"Password for {name}: ")
        if len(pw) < 8:
            print("  At least 8 characters, please.")
            continue
        if getpass.getpass("  Again: ") != pw:
            print("  Didn't match; try again.")
            continue
        return pw


def seed(session: Session, reset_passwords: bool = False) -> None:
    users: dict[str, User] = {}
    for key, display in USERS:
        user = session.scalar(select(User).where(User.name == display))
        if user is None:
            email = input(f"Email for {display} (used to log in): ").strip().lower()
            user = User(
                name=display, email=email, password_hash=hash_password(_prompt_password(display))
            )
            session.add(user)
            print(f"Created {display}.")
        elif reset_passwords:
            user.password_hash = hash_password(_prompt_password(display))
            print(f"Reset {display}'s password.")
        else:
            print(f"{display} already exists; skipping.")
        users[key] = user
    session.flush()

    for cal_id, display, owner_key in CALENDARS:
        cal = session.get(Calendar, cal_id)
        owner_id = users[owner_key].id if owner_key else None
        if cal is None:
            session.add(Calendar(id=cal_id, name=display, owner_user_id=owner_id))
        else:
            cal.name, cal.owner_user_id = display, owner_id
    session.flush()

    for user in users.values():
        for cal_id, color in DEFAULT_COLORS.items():
            if session.get(ViewerCalendarColor, (user.id, cal_id)) is None:
                session.add(ViewerCalendarColor(user_id=user.id, calendar_id=cal_id, color=color))

    session.commit()
    print("Calendars and default colors are in place.")


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--reset-passwords", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as session:
        seed(session, reset_passwords=args.reset_passwords)


if __name__ == "__main__":
    main()
