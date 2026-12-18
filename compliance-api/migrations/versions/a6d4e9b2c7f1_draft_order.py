"""Add Draft Order fields and the OTBH order status (COMP-974)

Revision ID: a6d4e9b2c7f1
Revises: f3b8d1c6a2e9
Create Date: 2026-12-17 09:00:00.000000

"""
import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision = 'a6d4e9b2c7f1'
down_revision = 'f3b8d1c6a2e9'
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TYPE orderstatusenum ADD VALUE IF NOT EXISTS 'OTBH'")
    op.execute("COMMIT;")

    with op.batch_alter_table('orders', schema=None) as batch_op:
        batch_op.add_column(sa.Column('is_draft', sa.Boolean(), server_default=sa.text('false'), nullable=False,
                                      comment='True for a Draft Order created from a Referral to Order'))
        batch_op.add_column(sa.Column('response_due_date', sa.DateTime(timezone=True), nullable=True,
                                      comment='The date the holder response to a Draft Order is due'))

    with op.batch_alter_table('orders_version', schema=None) as batch_op:
        batch_op.add_column(sa.Column('is_draft', sa.Boolean(), autoincrement=False, nullable=True,
                                      comment='True for a Draft Order created from a Referral to Order'))
        batch_op.add_column(sa.Column('response_due_date', sa.DateTime(timezone=True), autoincrement=False,
                                      nullable=True, comment='The date the holder response to a Draft Order is due'))
        batch_op.add_column(sa.Column('is_draft_mod', sa.Boolean(), server_default=sa.text('false'), nullable=False))
        batch_op.add_column(sa.Column('response_due_date_mod', sa.Boolean(), server_default=sa.text('false'),
                                      nullable=False))


def downgrade():
    with op.batch_alter_table('orders_version', schema=None) as batch_op:
        batch_op.drop_column('response_due_date_mod')
        batch_op.drop_column('is_draft_mod')
        batch_op.drop_column('response_due_date')
        batch_op.drop_column('is_draft')

    with op.batch_alter_table('orders', schema=None) as batch_op:
        batch_op.drop_column('response_due_date')
        batch_op.drop_column('is_draft')

    # Postgres cannot drop an enum value; move OTBH rows back to CREATED so the old code can read them.
    # The OTBH value itself stays in orderstatusenum.
    op.execute("UPDATE orders SET order_status='CREATED' WHERE order_status='OTBH'")
    op.execute("UPDATE orders_version SET order_status='CREATED' WHERE order_status='OTBH'")
