"""Dashboard financeiro (Historia 5.6): despesas e resumo por periodo.

Restrito ao administrador (Historia 5.5, criterios 2 e 3).
"""
from flask import request
from flask_login import current_user, login_required
from flask_restful import Resource

from app.auth.rbac import roles_required
from app.extensions import db
from app.models import Expense
from app.schemas import json_body, parse_date, require
from app.schemas.finance import dump_expense, dump_summary, load_expense
from app.services.finance_service import summary
from app.utils.tenant import get_owned, scoped


def period_args():
    require(request.args, "start", "end")
    return parse_date(request.args["start"], "start"), parse_date(request.args["end"], "end")


class FinanceSummary(Resource):
    method_decorators = [login_required]

    @roles_required("administrador")
    def get(self):
        start, end = period_args()
        return dump_summary(summary(current_user.tenant, start, end), start, end)


class ExpenseList(Resource):
    method_decorators = [login_required]

    @roles_required("administrador")
    def get(self):
        start, end = period_args()
        q = scoped(Expense).filter(Expense.incurred_on.between(start, end))
        return [dump_expense(e) for e in q.order_by(Expense.incurred_on, Expense.id)]

    @roles_required("administrador")
    def post(self):
        e = Expense(tenant_id=current_user.tenant_id, **load_expense(json_body()))
        db.session.add(e)
        db.session.commit()
        return dump_expense(e), 201


class ExpenseItem(Resource):
    method_decorators = [login_required]

    @roles_required("administrador")
    def delete(self, expense_id):
        db.session.delete(get_owned(Expense, expense_id))
        db.session.commit()
        return "", 204
