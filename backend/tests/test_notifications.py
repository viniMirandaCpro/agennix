"""Historia 5.3 (lembretes por SMS) e criterio 3 da 5.12 (confirmacao por SMS)."""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Appointment, Client, Notification
from app.services.sms_service import message_for, send_sms
from app.tasks.reminders import run_once
from tests.test_appointments import book
from tests.test_public_booking import public_book

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)


@pytest.fixture
def customer(tenant):
    c = Client(tenant_id=tenant.id, name="Maria", whatsapp="+5511987654321")
    db.session.add(c)
    db.session.commit()
    return c


@pytest.fixture(autouse=True)
def sms_on(tenant):
    """SMS vem desligado por padrao; os testes de SMS daqui ligam, os de email desligam."""
    tenant.sms_enabled = True
    db.session.commit()


@pytest.fixture(autouse=True)
def emails(monkeypatch):
    """Substitui o envio de email do job: grava (destino, assunto, html)."""
    out = []

    def fake(to, subject, html):
        out.append((to, subject, html))
        return f"EM{len(out)}"

    monkeypatch.setattr("app.tasks.reminders.send_email", fake)
    return out


def make_appt(tenant, professional, service, customer, starts_at, *, created_at=None, status="confirmado"):
    a = Appointment(
        tenant_id=tenant.id,
        client=customer,
        professional=professional,
        service=service,
        starts_at=starts_at,
        ends_at=starts_at + timedelta(minutes=30),
        price_charged=service.price,
        status=status,
        created_at=created_at or starts_at - timedelta(days=1),
    )
    db.session.add(a)
    db.session.commit()
    return a


def notify(appt, type="confirmacao", **kw):
    n = Notification(
        tenant_id=appt.tenant_id,
        appointment=appt,
        type=type,
        channel=kw.pop("channel", "sms"),
        destination=appt.client.whatsapp,
        scheduled_for=kw.pop("scheduled_for", NOW),
        **kw,
    )
    db.session.add(n)
    db.session.commit()
    return n


def test_notification_is_unique_per_appointment_and_type(tenant, professional, service, customer):
    appt = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    notify(appt, "lembrete")
    with pytest.raises(IntegrityError):
        notify(appt, "lembrete")
    db.session.rollback()


def test_channel_rejects_whatsapp(tenant, professional, service, customer):
    appt = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    with pytest.raises(IntegrityError):
        notify(appt, channel="whatsapp")
    db.session.rollback()


class FakeResponse:
    def __init__(self, ok, payload):
        self.ok, self._payload, self.text = ok, payload, str(payload)

    def json(self):
        return self._payload


@pytest.fixture
def smsmais(app, monkeypatch):
    """Token de mentira e requests.post gravando as chamadas."""
    app.config.update(SMSMAIS_TOKEN="tok")
    calls, reply = [], {"response": FakeResponse(True, {"sucesso": True, "id": 12345, "status": "queued"})}

    def fake_post(url, **kw):
        calls.append((url, kw))
        return reply["response"]

    monkeypatch.setattr("app.services.sms_service.requests.post", fake_post)
    return calls, reply


def test_send_sms_posts_to_smsmais(smsmais):
    calls, _ = smsmais
    assert send_sms("+5511987654321", "oi") == "12345"
    url, kw = calls[0]
    assert url == "https://smsmais.com/api/enviar_sms.php"
    assert kw["headers"] == {"Authorization": "Bearer tok"}
    assert kw["json"] == {"to": "5511987654321", "message": "oi", "tipo": "sms"}
    assert kw["timeout"] == 10


@pytest.mark.parametrize("response", [
    FakeResponse(False, {"error": "Unauthorized: invalid token"}),
    FakeResponse(True, {"sucesso": False, "error": "invalid token"}),
])
def test_send_sms_raises_provider_error(smsmais, response):
    _, reply = smsmais
    reply["response"] = response
    with pytest.raises(RuntimeError, match="invalid token"):
        send_sms("+5511987654321", "oi")


def test_send_sms_without_credentials(smsmais, app):
    calls, _ = smsmais
    app.config.update(SMSMAIS_TOKEN="")
    with pytest.raises(RuntimeError, match="SMSMAIS não configurado"):
        send_sms("+5511987654321", "oi")
    assert calls == []


def test_message_has_five_fields_without_accents(tenant, professional, service, customer):
    tenant.name, professional.name, customer.name = "Barbearia São Jorge", "João", "Ana Lúcia"
    appt = make_appt(tenant, professional, service, customer, datetime(2026, 11, 30, 13, 0, tzinfo=timezone.utc))
    assert message_for(notify(appt, "confirmacao")) == (
        "Barbearia Sao Jorge: Ola Ana, seu horario de Corte com Joao esta confirmado para 30/11 as 10:00."
    )
    assert message_for(notify(appt, "lembrete")) == (
        "Barbearia Sao Jorge: Ola Ana, lembrete: Corte com Joao em 30/11 as 10:00."
    )


def test_message_uses_tenant_timezone(tenant, professional, service, customer):
    appt = make_appt(tenant, professional, service, customer, datetime(2026, 12, 1, 2, 30, tzinfo=timezone.utc))
    assert message_for(notify(appt, "lembrete")).endswith("em 30/11 as 23:30.")


def test_public_booking_queues_confirmation_by_email_and_sms(client, professional, service):
    assert public_book(client, professional, service).status_code == 201
    got = {n.channel: n for n in Notification.query}
    assert set(got) == {"email", "sms"}
    assert (got["sms"].type, got["sms"].status, got["sms"].destination, got["sms"].attempts) == (
        "confirmacao", "pendente", "+5511987654321", 0
    )
    assert got["email"].destination == "maria@teste.dev"


def test_sms_off_queues_only_email(client, tenant, professional, service):
    tenant.sms_enabled = False
    db.session.commit()
    assert public_book(client, professional, service).status_code == 201
    assert [n.channel for n in Notification.query] == ["email"]


def test_panel_booking_has_no_confirmation(auth_client, professional, service, customer):
    assert book(auth_client, professional, service, customer).status_code == 201
    assert Notification.query.count() == 0


def test_conflicting_public_booking_leaves_no_notification(client, professional, service):
    assert public_book(client, professional, service).status_code == 201
    assert public_book(client, professional, service, whatsapp="11912345678").status_code == 409
    assert Notification.query.count() == 2  # so as da primeira reserva (email + sms)


def fake_sender(monkeypatch, fail_for=()):
    """Substitui o envio do job: grava (numero, texto) e falha para os numeros em fail_for."""
    sent = []

    def fake(to, body):
        if to in fail_for:
            raise ConnectionError("SMSMAIS fora do ar")
        sent.append((to, body))
        return f"SM{len(sent)}"

    monkeypatch.setattr("app.tasks.reminders.send_sms", fake)
    return sent


@pytest.fixture
def sent(monkeypatch):
    return fake_sender(monkeypatch)


def test_reminder_is_queued_and_sent_once(sent, tenant, professional, service, customer):
    appt = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)
    run_once(NOW)
    assert len(sent) == 1
    assert sent[0][0] == "+5511987654321" and "lembrete" in sent[0][1]
    n = Notification.query.one()
    assert (n.type, n.channel, n.status, n.provider_message_id, n.attempts) == ("lembrete", "sms", "enviada", "SM1", 1)
    assert n.scheduled_for == appt.starts_at - timedelta(hours=2)
    assert n.sent_at == NOW


def test_no_reminder_outside_window(sent, tenant, professional, service, customer):
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=3))
    run_once(NOW)
    assert sent == [] and Notification.query.count() == 0


def test_no_reminder_when_booked_inside_window(sent, tenant, professional, service, customer):
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1), created_at=NOW - timedelta(minutes=30))
    run_once(NOW)
    assert sent == [] and Notification.query.count() == 0


def test_no_reminder_for_cancelled(sent, tenant, professional, service, customer):
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1), status="cancelado")
    run_once(NOW)
    assert sent == [] and Notification.query.count() == 0


def test_no_reminder_for_started_appointment(sent, tenant, professional, service, customer):
    make_appt(tenant, professional, service, customer, NOW - timedelta(minutes=10))
    run_once(NOW)
    assert sent == [] and Notification.query.count() == 0


def test_client_without_phone_gets_only_email_reminder(sent, emails, tenant, professional, service):
    no_phone = Client(tenant_id=tenant.id, name="Ana", email="ana@x.dev")
    db.session.add(no_phone)
    make_appt(tenant, professional, service, no_phone, NOW + timedelta(hours=1))
    run_once(NOW)
    assert sent == []
    assert [(to, "lembrete" in subject) for to, subject, _ in emails] == [("ana@x.dev", True)]


def test_reminder_goes_by_email_and_sms_when_both_exist(sent, emails, tenant, professional, service, customer):
    customer.email = "maria@teste.dev"
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)
    assert len(sent) == 1 and [e[0] for e in emails] == ["maria@teste.dev"]


def test_reminder_sms_off_sends_only_email(sent, emails, tenant, professional, service, customer):
    tenant.sms_enabled = False
    customer.email = "maria@teste.dev"
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)
    assert sent == [] and len(emails) == 1


def test_confirmation_is_sent_by_job(sent, emails, client, professional, service):
    public_book(client, professional, service)
    run_once()
    assert len(sent) == 1 and "confirmado" in sent[0][1]
    assert len(emails) == 1 and emails[0][0] == "maria@teste.dev"
    assert {n.status for n in Notification.query} == {"enviada"}


def test_messages_carry_cancel_link(sent, emails, client, professional, service):
    public_book(client, professional, service)
    run_once()
    code = Appointment.query.one().cancel_code
    link = f"http://localhost:3000/c/{code}"
    assert sent[0][1].endswith(f"Cancelar: {link}")
    assert link in emails[0][2]


def test_cancelled_before_confirmation_is_not_sent(sent, client, professional, service):
    public_book(client, professional, service)
    Appointment.query.one().status = "cancelado"
    db.session.commit()
    run_once()
    assert sent == []
    assert {(n.status, n.error_message) for n in Notification.query} == {("falhou", "Agendamento cancelado")}


def test_failure_retries_then_gives_up(monkeypatch, tenant, professional, service, customer):
    fake_sender(monkeypatch, fail_for={"+5511987654321"})
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)
    n = Notification.query.one()
    assert (n.status, n.attempts, n.error_message) == ("pendente", 1, "SMSMAIS fora do ar")
    run_once(NOW)
    run_once(NOW)
    assert (n.status, n.attempts) == ("falhou", 3)


def test_one_failure_does_not_block_others(monkeypatch, tenant, professional, service, customer):
    sent = fake_sender(monkeypatch, fail_for={"+5511987654321"})
    other = Client(tenant_id=tenant.id, name="Pedro", whatsapp="+5511912345678")
    db.session.add(other)
    first = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    second = make_appt(tenant, professional, service, other, NOW + timedelta(hours=1, minutes=30))
    run_once(NOW)
    by_appt = {n.appointment_id: n for n in Notification.query}
    assert (by_appt[first.id].status, by_appt[first.id].attempts) == ("pendente", 1)
    assert by_appt[second.id].status == "enviada"
    assert [to for to, _ in sent] == ["+5511912345678"]


def test_pending_after_start_is_not_sent(monkeypatch, tenant, professional, service, customer):
    fake_sender(monkeypatch, fail_for={"+5511987654321"})
    make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)  # 1a tentativa falha; job fica parado ate depois do horario
    sent = fake_sender(monkeypatch)
    run_once(NOW + timedelta(hours=4))
    n = Notification.query.one()
    assert sent == []
    assert (n.status, n.error_message) == ("falhou", "Horário já passou")


def test_pending_for_finished_appointment_is_not_sent(sent, tenant, professional, service, customer):
    appt = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1), status="concluido")
    notify(appt, "confirmacao")
    run_once(NOW)
    n = Notification.query.one()
    assert sent == []
    assert (n.status, n.error_message) == ("falhou", "Agendamento concluido")


def move_to_next_week(http, appt):
    """Remarca pelo painel para 07/12 10:00 (Sao Paulo) = NOW + 7 dias + 1h."""
    r = http.put(f"/api/appointments/{appt.id}", json={"date": "2026-12-07", "time": "10:00", "confirm_past": True})
    assert r.status_code == 200


def test_reschedule_after_reminder_gets_new_reminder(sent, auth_client, tenant, professional, service, customer):
    appt = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)
    move_to_next_week(auth_client, appt)
    run_once(NOW + timedelta(days=7))
    assert len(sent) == 2
    assert sent[1][1].endswith("em 07/12 as 10:00.")


def test_reschedule_drops_pending_reminder(monkeypatch, auth_client, tenant, professional, service, customer):
    fake_sender(monkeypatch, fail_for={"+5511987654321"})
    appt = make_appt(tenant, professional, service, customer, NOW + timedelta(hours=1))
    run_once(NOW)  # lembrete pendente, aguardando nova tentativa
    sent = fake_sender(monkeypatch)
    move_to_next_week(auth_client, appt)
    run_once(NOW)
    assert sent == []


def test_scheduler_command_is_registered(app):
    assert "scheduler" in app.cli.commands
