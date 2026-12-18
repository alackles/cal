"""user clock preference

Revision ID: 7632140184e5
Revises: ef88c877efc5
Create Date: 2026-12-18 09:41:00.600575

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "7632140184e5"
down_revision: str | Sequence[str] | None = "ef88c877efc5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Each user's clock: 12h (2:00 PM) or 24h (14:00). Existing users get 12h."""
    op.add_column(
        "users", sa.Column("clock", sa.String(length=16), server_default="12h", nullable=False)
    )
    op.create_check_constraint("clock", "users", "clock IN ('12h', '24h')")


def downgrade() -> None:
    op.drop_constraint("clock", "users", type_="check")
    op.drop_column("users", "clock")
