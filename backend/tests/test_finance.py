"""Historia 5.6: dashboard financeiro (despesas e resumo por periodo)."""
from datetime import date
from decimal import Decimal

from app.extensions import db
from app.models import Expense, Tenant
from tests.test_rbac import login_as, make_user

NOVEMBER = "start=2026-11-01&end=2026-11-30"
RENT = {"category": "aluguel", "description": "Aluguel da sala", "amount": "1500", "incurred_on": "2026-11-05"}


def expense(tenant, day, amount, category="outros"):
    e = Expense(
        tenant_id=tenant.id,
        category=category,
        description="Despesa",
        amount=Decimal(amount),
        incurred_on=date.fromisoformat(day),
    )
    db.session.add(e)
    db.session.commit()
    return e


def other_tenant():
    t = Tenant(name="Outra Loja", slug="outra")
    db.session.add(t)
    db.session.commit()
    return t


def test_expense_create_and_list(auth_client):
    r = auth_client.post("/api/expenses", json=RENT)
    assert r.status_code == 201
    assert r.json["amount"] == "1500.00"
    assert r.json["incurred_on"] == "2026-11-05"

    items = auth_client.get(f"/api/expenses?{NOVEMBER}").json
    assert [e["description"] for e in items] == ["Aluguel da sala"]
    assert auth_client.get("/api/expenses?start=2026-12-01&end=2026-12-31").json == []


def test_expense_validation(auth_client):
    r = auth_client.post("/api/expenses", json={})
    assert r.status_code == 400
    assert set(r.json["fields"]) == {"category", "description", "amount", "incurred_on"}

    for override in ({"category": "lazer"}, {"amount": "0"}, {"amount": "abc"}, {"description": "  "}):
        r = auth_client.post("/api/expenses", json={**RENT, **override})
        assert r.status_code == 400, override


def test_expense_delete_is_scoped(auth_client, tenant):
    own = expense(tenant, "2026-11-10", "100.00")
    foreign = expense(other_tenant(), "2026-11-10", "100.00")

    assert auth_client.delete(f"/api/expenses/{own.id}").status_code == 204
    assert auth_client.get(f"/api/expenses?{NOVEMBER}").json == []
    assert auth_client.delete(f"/api/expenses/{foreign.id}").status_code == 404


def test_financial_endpoints_admin_only(client, tenant, professional):
    e = expense(tenant, "2026-11-10", "100.00")
    make_user(tenant, "atendente@teste.dev", "atendente")
    make_user(tenant, "prof@teste.dev", "profissional", professional=professional)

    for email in ("atendente@teste.dev", "prof@teste.dev"):
        assert login_as(client, email).status_code == 200
        assert client.get(f"/api/expenses?{NOVEMBER}").status_code == 403
        assert client.post("/api/expenses", json=RENT).status_code == 403
        assert client.delete(f"/api/expenses/{e.id}").status_code == 403
        client.post("/api/auth/logout")
