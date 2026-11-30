"""Agregacao financeira por periodo (Historia 5.6).

Receita = price_charged dos atendimentos concluidos (snapshot, modelagem 4.1).
Sem pacotes, caixa e producao coincidem; 'payments' entra com a historia de pacotes (modelagem 4.5).
"""
from datetime import time, timedelta
from decimal import Decimal

from sqlalchemy import func

from app.extensions import db
from app.models import Appointment, Expense, Professional, Service
from app.services.appointment_service import local_datetime


def _revenue_by(tenant, model, fk, start, end):
    total = func.sum(Appointment.price_charged)
    rows = (
        db.session.query(model.id, model.name, func.count(Appointment.id), total)
        .join(Appointment, fk == model.id)
        .filter(
            Appointment.tenant_id == tenant.id,
            Appointment.status == "concluido",
            Appointment.starts_at >= local_datetime(tenant, start, time.min),
            Appointment.starts_at < local_datetime(tenant, end + timedelta(days=1), time.min),
        )
        .group_by(model.id, model.name)
        .order_by(total.desc(), model.name)
    )
    return [{"id": i, "name": n, "count": c, "total": t} for i, n, c, t in rows]


def summary(tenant, start, end):
    by_service = _revenue_by(tenant, Service, Appointment.service_id, start, end)
    revenue = sum((s["total"] for s in by_service), Decimal("0.00"))
    expenses = (
        db.session.query(func.coalesce(func.sum(Expense.amount), 0))
        .filter(Expense.tenant_id == tenant.id, Expense.incurred_on.between(start, end))
        .scalar()
    )
    return {
        "revenue": revenue,
        "expenses": expenses,
        "result": revenue - expenses,
        "by_service": by_service,
        "by_professional": _revenue_by(tenant, Professional, Appointment.professional_id, start, end),
    }
