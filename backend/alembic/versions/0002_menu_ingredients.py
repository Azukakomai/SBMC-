"""menu_ingredients

Revision ID: 0002_menu_ingredients
Revises: 0001_initial
"""
from __future__ import annotations

from alembic import op

revision = "0002_menu_ingredients"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    from app.database import Base
    from app import models  # noqa: F401

    Base.metadata.tables["menu_ingredients"].create(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    from app.database import Base
    from app import models  # noqa: F401

    Base.metadata.tables["menu_ingredients"].drop(bind=op.get_bind(), checkfirst=True)