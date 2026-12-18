"""two-level salience and who's taking Charlie

Revision ID: b3d1f0a7c2e4
Revises: 7632140184e5
Create Date: 2026-12-18 14:30:00

Plan: docs/plans/2026-12-18-salience-and-taking-charlie.md. "aware" becomes
"fyi" (the new default), and Charlie's events record who's taking her as a
list of user ids, with a nullable per-occurrence override on exceptions.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b3d1f0a7c2e4"
down_revision: str | Sequence[str] | None = "7632140184e5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("UPDATE events SET salience = 'fyi' WHERE salience = 'aware'")
    op.execute("UPDATE event_exceptions SET salience = 'fyi' WHERE salience = 'aware'")
    op.drop_constraint("salience", "events", type_="check")
    op.create_check_constraint("salience", "events", "salience IN ('fyi', 'important')")
    op.drop_constraint("exc_salience", "event_exceptions", type_="check")
    op.create_check_constraint(
        "exc_salience", "event_exceptions", "salience IN ('fyi', 'important')"
    )
    op.add_column(
        "events",
        sa.Column("takers", postgresql.ARRAY(sa.Integer()), server_default="{}", nullable=False),
    )
    op.add_column(
        "event_exceptions", sa.Column("takers", postgresql.ARRAY(sa.Integer()), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("event_exceptions", "takers")
    op.drop_column("events", "takers")
    for table, name in (("events", "salience"), ("event_exceptions", "exc_salience")):
        op.drop_constraint(name, table, type_="check")
        op.create_check_constraint(name, table, "salience IN ('fyi', 'aware', 'important')")
