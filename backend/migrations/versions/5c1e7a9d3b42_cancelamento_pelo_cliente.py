"""cancelamento pelo cliente: codigo do link, SMS opcional e antecedencia

Revision ID: 5c1e7a9d3b42
Revises: 171a4e0c0845
Create Date: 2026-12-01 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '5c1e7a9d3b42'
down_revision = '171a4e0c0845'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('appointments', sa.Column('cancel_code', sa.String(length=12), nullable=True))
    op.create_unique_constraint('uq_appointments_cancel_code', 'appointments', ['cancel_code'])
    op.add_column('tenants', sa.Column('sms_enabled', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('tenants', sa.Column('cancel_min_hours', sa.Integer(), server_default='0', nullable=False))
    # tenants que ja recebiam SMS continuam recebendo
    op.execute("UPDATE tenants SET sms_enabled = true")
    # email e SMS do mesmo tipo passam a coexistir
    op.drop_constraint('notifications_unique_per_appointment', 'notifications', type_='unique')
    op.create_unique_constraint(
        'notifications_unique_per_appointment', 'notifications', ['appointment_id', 'type', 'channel']
    )


def downgrade():
    op.drop_constraint('notifications_unique_per_appointment', 'notifications', type_='unique')
    op.create_unique_constraint(
        'notifications_unique_per_appointment', 'notifications', ['appointment_id', 'type']
    )
    op.drop_column('tenants', 'cancel_min_hours')
    op.drop_column('tenants', 'sms_enabled')
    op.drop_constraint('uq_appointments_cancel_code', 'appointments', type_='unique')
    op.drop_column('appointments', 'cancel_code')
