"""Historia 5.6: dashboard financeiro (despesas e resumo por periodo)."""
from datetime import date, time, timedelta
from decimal import Decimal
from itertools import count

from app.extensions import db
from app.models import Appointment, Client, Expense, Professional, Service, Tenant
from app.services.appointment_service import local_datetime
from tests.test_rbac import login_as, make_user

phones = count(1)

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


def appt(tenant, professional, service, local_dt, status="concluido", price=None):
    """local_dt: 'AAAA-MM-DD HH:MM' no fuso do estabelecimento."""
    day, at = local_dt.split()
    starts_at = local_datetime(tenant, date.fromisoformat(day), time.fromisoformat(at))
    a = Appointment(
        tenant_id=tenant.id,
        client=Client(tenant_id=tenant.id, name="Cliente", whatsapp=f"+55119{next(phones):08d}"),
        professional=professional,
        service=service,
        starts_at=starts_at,
        ends_at=starts_at + timedelta(minutes=30),
        status=status,
        price_charged=Decimal(price) if price else service.price,
    )
    db.session.add(a)
    db.session.commit()
    return a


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
        assert client.get(f"/api/finance?{NOVEMBER}").status_code == 403
        assert client.get(f"/api/expenses?{NOVEMBER}").status_code == 403
        assert client.post("/api/expenses", json=RENT).status_code == 403
        assert client.delete(f"/api/expenses/{e.id}").status_code == 403
        client.post("/api/auth/logout")


def test_finance_counts_only_concluded(auth_client, tenant, professional, service):
    appt(tenant, professional, service, "2026-11-10 09:00", price="35.00")  # preco antigo, servico hoje custa 40
    appt(tenant, professional, service, "2026-11-10 10:00", status="confirmado")
    appt(tenant, professional, service, "2026-11-10 11:00", status="cancelado")
    appt(tenant, professional, service, "2026-11-10 12:00", status="nao_compareceu")

    r = auth_client.get(f"/api/finance?{NOVEMBER}").json
    assert r["revenue"] == "35.00"
    assert r["by_service"] == [{"id": service.id, "name": "Corte", "count": 1, "total": "35.00"}]


def test_finance_period_uses_tenant_timezone(auth_client, tenant, professional, service):
    appt(tenant, professional, service, "2026-10-31 23:30")  # 02:30 UTC de 01/11
    appt(tenant, professional, service, "2026-11-01 00:30")

    assert auth_client.get("/api/finance?start=2026-11-01&end=2026-11-01").json["revenue"] == "40.00"
    assert auth_client.get("/api/finance?start=2026-10-31&end=2026-10-31").json["revenue"] == "40.00"


def test_finance_groups_by_service_and_professional(auth_client, tenant, professional, service):
    beard = Service(tenant_id=tenant.id, name="Barba", duration_minutes=30, price=Decimal("30.00"))
    ana = Professional(tenant_id=tenant.id, name="Ana")
    appt(tenant, professional, service, "2026-11-10 09:00")
    appt(tenant, professional, beard, "2026-11-10 10:00")
    appt(tenant, ana, service, "2026-11-10 09:00")

    r = auth_client.get(f"/api/finance?{NOVEMBER}").json
    assert r["revenue"] == "110.00"
    assert [(s["name"], s["count"], s["total"]) for s in r["by_service"]] == [("Corte", 2, "80.00"), ("Barba", 1, "30.00")]
    assert [(p["name"], p["count"], p["total"]) for p in r["by_professional"]] == [("Joao", 2, "70.00"), ("Ana", 1, "40.00")]


def test_finance_expenses_and_result(auth_client, tenant, professional, service):
    expense(tenant, "2026-11-10", "100.00")
    expense(tenant, "2026-11-30", "50.00")
    expense(tenant, "2026-12-01", "999.00")
    appt(tenant, professional, service, "2026-11-10 09:00")

    r = auth_client.get(f"/api/finance?{NOVEMBER}").json
    assert (r["revenue"], r["expenses"], r["result"]) == ("40.00", "150.00", "-110.00")


def test_finance_empty_period(auth_client):
    r = auth_client.get(f"/api/finance?{NOVEMBER}").json
    assert (r["revenue"], r["expenses"], r["result"]) == ("0.00", "0.00", "0.00")
    assert r["by_service"] == [] and r["by_professional"] == []
    assert (r["start"], r["end"]) == ("2026-11-01", "2026-11-30")


def test_finance_isolated_by_tenant(auth_client):
    other = other_tenant()
    prof = Professional(tenant_id=other.id, name="Outro")
    svc = Service(tenant_id=other.id, name="Outro corte", duration_minutes=30, price=Decimal("99.00"))
    appt(other, prof, svc, "2026-11-10 09:00")
    expense(other, "2026-11-10", "500.00")

    r = auth_client.get(f"/api/finance?{NOVEMBER}").json
    assert (r["revenue"], r["expenses"], r["by_service"]) == ("0.00", "0.00", [])


def test_finance_requires_period(auth_client):
    assert auth_client.get("/api/finance").status_code == 400
