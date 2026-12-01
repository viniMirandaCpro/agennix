"""Cancelamento pelo link do cliente, configuracoes do tenant e envio pelo Resend."""
from datetime import datetime, timedelta, timezone

import pytest

from app.extensions import db
from app.models import Appointment, Client
from app.services.email_service import send_email
from tests.test_notifications import FakeResponse
from tests.test_rbac import login_as, make_user
from tests.test_public_booking import public_book, slots


@pytest.fixture
def booked(client, professional, service):
    assert public_book(client, professional, service).status_code == 201
    return Appointment.query.one()


def test_booking_gets_cancel_code(booked):
    assert len(booked.cancel_code) >= 8


def test_get_shows_summary_without_personal_data(client, booked):
    r = client.get(f"/api/cancel/{booked.cancel_code}")
    assert r.status_code == 200
    assert r.json["status"] == "confirmado" and r.json["service"] == "Corte"
    assert "maria" not in r.get_data(as_text=True).lower()


def test_cancel_frees_the_slot(client, professional, service, booked):
    assert "10:00" not in slots(client, professional, service)
    r = client.post(f"/api/cancel/{booked.cancel_code}")
    assert r.status_code == 200 and r.json["status"] == "cancelado"
    assert (booked.cancellation_reason, booked.cancelled_at is not None) == ("Cancelado pelo cliente", True)
    assert "10:00" in slots(client, professional, service)


def test_cancel_twice_is_idempotent(client, booked):
    assert client.post(f"/api/cancel/{booked.cancel_code}").status_code == 200
    assert client.post(f"/api/cancel/{booked.cancel_code}").status_code == 200


def test_unknown_code_is_404(client):
    assert client.get("/api/cancel/naoexiste").status_code == 404
    assert client.post("/api/cancel/naoexiste").status_code == 404


def test_cannot_cancel_past_appointment(client, booked):
    booked.starts_at = datetime.now(timezone.utc) - timedelta(hours=1)
    booked.ends_at = booked.starts_at + timedelta(minutes=30)
    db.session.commit()
    assert client.post(f"/api/cancel/{booked.cancel_code}").status_code == 409


def test_cancel_respects_min_hours(client, tenant, booked):
    tenant.cancel_min_hours = 24 * 30  # a reserva e daqui a 7 dias
    db.session.commit()
    r = client.post(f"/api/cancel/{booked.cancel_code}")
    assert r.status_code == 409 and "720h" in r.json["message"]
    assert booked.status == "confirmado"


def test_booking_requires_valid_email(client, professional, service):
    assert public_book(client, professional, service, email="").status_code == 400
    assert public_book(client, professional, service, email="isso-nao-e-email").status_code == 400
    assert Appointment.query.count() == 0


def test_new_booking_updates_client_email(client, professional, service):
    assert public_book(client, professional, service).status_code == 201
    assert public_book(client, professional, service, time="11:00", email="novo@teste.dev").status_code == 201
    assert Client.query.one().email == "novo@teste.dev"


def test_settings_need_login(client):
    assert client.get("/api/tenant").status_code == 401


def test_settings_are_admin_only(client, tenant):
    make_user(tenant, "bia@teste.dev", "atendente")
    login_as(client, "bia@teste.dev")
    assert client.get("/api/tenant").status_code == 403
    assert client.patch("/api/tenant", json={"sms_enabled": True}).status_code == 403


def test_settings_default_values(auth_client):
    assert auth_client.get("/api/tenant").json == {"sms_enabled": False, "cancel_min_hours": 0}


def test_settings_patch(auth_client, tenant):
    r = auth_client.patch("/api/tenant", json={"sms_enabled": True, "cancel_min_hours": 3})
    assert r.status_code == 200 and r.json == {"sms_enabled": True, "cancel_min_hours": 3}
    assert (tenant.sms_enabled, tenant.cancel_min_hours) == (True, 3)


@pytest.mark.parametrize("body", [{"sms_enabled": "sim"}, {"cancel_min_hours": -1}, {"cancel_min_hours": "x"}])
def test_settings_reject_invalid(auth_client, body):
    assert auth_client.patch("/api/tenant", json=body).status_code == 400


@pytest.fixture
def resend(app, monkeypatch):
    app.config.update(RESEND_API_KEY="re_key", MAIL_FROM="Teste <a@b.dev>")
    calls, reply = [], {"response": FakeResponse(True, {"id": "abc"})}

    def fake_post(url, **kw):
        calls.append((url, kw))
        return reply["response"]

    monkeypatch.setattr("app.services.email_service.requests.post", fake_post)
    return calls, reply


def test_send_email_posts_to_resend(resend):
    calls, _ = resend
    assert send_email("c@x.dev", "Oi", "<p>oi</p>") == "abc"
    url, kw = calls[0]
    assert url == "https://api.resend.com/emails"
    assert kw["headers"] == {"Authorization": "Bearer re_key"}
    assert kw["json"] == {"from": "Teste <a@b.dev>", "to": ["c@x.dev"], "subject": "Oi", "html": "<p>oi</p>"}


def test_send_email_raises_provider_error(resend):
    _, reply = resend
    reply["response"] = FakeResponse(False, {"message": "domain not verified"})
    with pytest.raises(RuntimeError, match="domain not verified"):
        send_email("c@x.dev", "Oi", "x")


def test_send_email_without_credentials(resend, app):
    calls, _ = resend
    app.config.update(RESEND_API_KEY="")
    with pytest.raises(RuntimeError, match="Resend não configurado"):
        send_email("c@x.dev", "Oi", "x")
    assert calls == []
