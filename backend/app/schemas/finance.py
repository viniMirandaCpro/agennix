"""Entrada/saida dos recursos financeiros (despesas e resumo por periodo)."""
from flask_restful import abort

from app.models.expense import CATEGORIES
from app.schemas import parse_date, parse_decimal, require


def dump_expense(e):
    return {
        "id": e.id,
        "category": e.category,
        "description": e.description,
        "amount": str(e.amount),
        "incurred_on": e.incurred_on.isoformat(),
    }


def load_expense(data):
    require(data, "category", "description", "amount", "incurred_on")
    if data["category"] not in CATEGORIES:
        abort(400, message="Categoria inválida")
    description = str(data["description"]).strip()
    if not description:
        abort(400, message="Informe a descrição")
    if len(description) > 255:
        abort(400, message="Descrição muito longa (máximo 255 caracteres)")
    amount = parse_decimal(data["amount"], "amount")
    if amount <= 0:
        abort(400, message="O valor deve ser maior que zero")
    return {
        "category": data["category"],
        "description": description,
        "amount": amount,
        "incurred_on": parse_date(data["incurred_on"], "incurred_on"),
    }
