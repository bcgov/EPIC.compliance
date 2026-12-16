"""Add Referral to Order enforcement action option (COMP-973)

Revision ID: f3b8d1c6a2e9
Revises: e4a7c2d9f1b6
Create Date: 2026-12-15 09:00:00.000000

"""
from alembic import op


# revision identifiers, used by Alembic.
revision = 'f3b8d1c6a2e9'
down_revision = 'e4a7c2d9f1b6'
branch_labels = None
depends_on = None


def upgrade():
    # Make room directly before Order (sort_order 5)
    op.execute("UPDATE enforcement_action_options SET sort_order = sort_order + 1 WHERE sort_order >= 5")
    op.execute("""
        INSERT INTO enforcement_action_options (id, name, sort_order, created_by, updated_by, created_date, updated_date, is_active, is_deleted)
        VALUES (13, 'Referral to Order', 5, 'system', 'system', NOW(), NOW(), true, false)
    """)
    op.execute("SELECT setval('enforcement_action_options_id_seq', 13, true)")


def downgrade():
    # Fails on the foreign key if a requirement already uses the option, so no data is lost silently
    op.execute("DELETE FROM enforcement_action_options WHERE id = 13")
    op.execute("UPDATE enforcement_action_options SET sort_order = sort_order - 1 WHERE sort_order > 5")
    op.execute("SELECT setval('enforcement_action_options_id_seq', 12, true)")
