"""Job que cria os lembretes da janela e envia os avisos pendentes, email e SMS (Historias 5.3 e 5.12).

Roda a cada minuto pelo comando `flask scheduler` (app/tasks/__init__.py).
A antecedencia vem de REMINDER_HOURS_BEFORE.
"""
from datetime import datetime, timedelta, timezone

from flask import current_app
from sqlalchemy import and_, exists

from app.extensions import db
from app.models import Appointment, Client, Notification, Tenant
from app.services.appointment_service import notification_targets
from app.services.email_service import email_for, send_email
from app.services.sms_service import message_for, send_sms

MAX_ATTEMPTS = 3
ACTIVE = ("pendente", "confirmado")


def queue_reminders(now):
    window = timedelta(hours=current_app.config["REMINDER_HOURS_BEFORE"])
    has_reminder = exists().where(
        and_(Notification.appointment_id == Appointment.id, Notification.type == "lembrete")
    )
    due = (
        Appointment.query.join(Client, Appointment.client_id == Client.id)
        .filter(
            Appointment.status.in_(ACTIVE),
            Appointment.starts_at > now,
            Appointment.starts_at <= now + window,
            # quem agendou dentro da janela acabou de agendar: nao precisa de lembrete
            Appointment.created_at <= Appointment.starts_at - window,
            ~has_reminder,
        )
        .all()
    )
    for appt in due:
        tenant = db.session.get(Tenant, appt.tenant_id)
        for channel, destination in notification_targets(tenant, appt.client):
            db.session.add(
                Notification(
                    tenant_id=appt.tenant_id,
                    appointment=appt,
                    type="lembrete",
                    channel=channel,
                    destination=destination,
                    scheduled_for=appt.starts_at - window,
                )
            )
    db.session.commit()


def deliver(n):
    """Envia pelo canal da notificacao e devolve o id do provedor."""
    if n.channel == "email":
        return send_email(n.destination, *email_for(n))
    return send_sms(n.destination, message_for(n))


def send_pending(now):
    # ponytail: sem trava de linha porque o agendador e um processo so (servico scheduler,
    # max_instances=1); com mais de um, buscar com FOR UPDATE SKIP LOCKED e commit no fim do lote.
    pending = (
        Notification.query.filter(Notification.status == "pendente", Notification.scheduled_for <= now)
        .order_by(Notification.scheduled_for)
        .all()
    )
    for n in pending:
        appt = n.appointment
        if appt.status not in ACTIVE:
            n.status, n.error_message = "falhou", f"Agendamento {appt.status}"
        elif appt.starts_at <= now:  # job parado ou tentativas atrasadas: SMS depois do horario so confunde
            n.status, n.error_message = "falhou", "Horário já passou"
        else:
            n.attempts += 1
            try:
                n.provider_message_id = deliver(n)
                n.status, n.sent_at = "enviada", now
            except Exception as e:  # rede, credencial ou recusa do SMSMAIS: tenta no proximo minuto
                n.error_message = str(e)
                if n.attempts >= MAX_ATTEMPTS:
                    n.status = "falhou"
        db.session.commit()  # um por mensagem: uma queda no meio do lote nao reenvia o que ja saiu


def run_once(now=None):
    now = now or datetime.now(timezone.utc)
    queue_reminders(now)
    send_pending(now)
