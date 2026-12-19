"""sync status for the Outlook mirror

Revision ID: c4e2a9d17b35
Revises: b3d1f0a7c2e4
Create Date: 2026-12-19 13:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c4e2a9d17b35"
down_revision: str | Sequence[str] | None = "b3d1f0a7c2e4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """One row per mirrored feed: when it last ran, last succeeded, and why it failed."""
    op.create_table(
        "sync_status",
        sa.Column("source", sa.String(length=16), primary_key=True),
        sa.Column("last_attempt_at", sa.DateTime(timezone=True)),
        sa.Column("last_success_at", sa.DateTime(timezone=True)),
        sa.Column("last_error", sa.Text()),
        sa.Column("event_count", sa.Integer()),
    )


def downgrade() -> None:
    op.drop_table("sync_status")
