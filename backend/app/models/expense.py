"""Despesa / custo do estabelecimento (Historia 5.6: "receita bruta, custos e crescimento").

Sem coluna 'recurring': despesa fixa e lancada a cada mes. Ver docs/modelagem.md secao 3.11.
"""
from app.extensions import db
from app.models.mixins import TenantMixin, TimestampMixin

CATEGORIES = ("aluguel", "produtos", "salarios", "comissao", "marketing", "impostos", "outros")


class Expense(TenantMixin, TimestampMixin, db.Model):
    __tablename__ = "expenses"

    id = db.Column(db.BigInteger, primary_key=True)
    category = db.Column(db.String(30), nullable=False)
    description = db.Column(db.String(255), nullable=False)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    incurred_on = db.Column(db.Date, nullable=False)

    __table_args__ = (
        db.CheckConstraint(
            "category IN ({})".format(",".join(f"'{c}'" for c in CATEGORIES)),
            name="ck_expenses_category",
        ),
        db.CheckConstraint("amount > 0", name="ck_expenses_amount_positive"),
        db.Index("ix_expenses_tenant_incurred", "tenant_id", "incurred_on"),
    )
