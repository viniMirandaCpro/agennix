"""Envio de email pelo Resend e texto das mensagens (confirmacao e lembrete).

Chamada direta na API REST com requests, como o SMS: um unico POST nao justifica SDK.
"""
from html import escape
from zoneinfo import ZoneInfo

import requests
from flask import current_app

from app.extensions import db
from app.models import Tenant
from app.services.appointment_service import cancel_url

RESEND_URL = "https://api.resend.com/emails"


def send_email(to, subject, html):
    """Envia e devolve o id da mensagem. Qualquer recusa vira RuntimeError."""
    key = current_app.config["RESEND_API_KEY"]
    sender = current_app.config["MAIL_FROM"]
    if not key or not sender:
        raise RuntimeError("Resend não configurado")
    r = requests.post(
        RESEND_URL,
        headers={"Authorization": f"Bearer {key}"},
        json={"from": sender, "to": [to], "subject": subject, "html": html},
        timeout=10,
    )
    if not r.ok:
        raise RuntimeError(r.text)
    return r.json()["id"]


def email_for(notification):
    """(assunto, html). Nome do cliente vem do formulario publico: sempre escapado."""
    appt = notification.appointment
    tenant = db.session.get(Tenant, notification.tenant_id)
    local = appt.starts_at.astimezone(ZoneInfo(tenant.timezone))
    name = escape(appt.client.name.split()[0])
    what = escape(f"{appt.service.name} com {appt.professional.name}")
    when = f"{local:%d/%m/%Y} às {local:%H:%M}"
    if notification.type == "confirmacao":
        subject = f"{tenant.name}: horário confirmado para {local:%d/%m} às {local:%H:%M}"
        intro = f"seu horário de <b>{what}</b> está confirmado para <b>{when}</b>."
    else:
        subject = f"{tenant.name}: lembrete do seu horário às {local:%H:%M}"
        intro = f"lembrete: <b>{what}</b> em <b>{when}</b>."
    body = f"<p>Olá {name}, {intro}</p>"
    if appt.cancel_code:
        body += f'<p>Precisa cancelar? <a href="{cancel_url(appt)}">Cancelar agendamento</a></p>'
    return subject, f"<p><b>{escape(tenant.name)}</b></p>{body}"
