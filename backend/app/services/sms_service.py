"""Envio de SMS pelo SMSMAIS e texto das mensagens (Historias 5.3 e 5.12).

Chamada direta na API REST com requests: um unico POST nao justifica SDK.
"""
import unicodedata
from zoneinfo import ZoneInfo

import requests
from flask import current_app

from app.extensions import db
from app.models import Tenant
from app.services.appointment_service import cancel_url

SMSMAIS_URL = "https://smsmais.com/api/enviar_sms.php"


def send_sms(to, body):
    """Envia e devolve o id da mensagem. Qualquer recusa vira RuntimeError."""
    token = current_app.config["SMSMAIS_TOKEN"]
    if not token:
        raise RuntimeError("SMSMAIS não configurado")
    r = requests.post(
        SMSMAIS_URL,
        headers={"Authorization": f"Bearer {token}"},
        json={"to": to.lstrip("+"), "message": body, "tipo": "sms"},
        timeout=10,
    )
    # corpo de erro nao e documentado: grava a resposta crua
    if not r.ok or not r.json().get("sucesso"):
        raise RuntimeError(r.text)
    return str(r.json()["id"])


def _ascii(text):
    # Acento faz o SMS cair de 160 para 70 caracteres por segmento.
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()


def message_for(notification):
    appt = notification.appointment
    tenant = db.session.get(Tenant, notification.tenant_id)
    local = appt.starts_at.astimezone(ZoneInfo(tenant.timezone))
    name = appt.client.name.split()[0]
    when = f"{local:%d/%m} as {local:%H:%M}"
    what = f"{appt.service.name} com {appt.professional.name}"
    if notification.type == "confirmacao":
        text = f"{tenant.name}: Ola {name}, seu horario de {what} esta confirmado para {when}."
    else:
        text = f"{tenant.name}: Ola {name}, lembrete: {what} em {when}."
    if appt.cancel_code:
        text += f" Cancelar: {cancel_url(appt)}"
    return _ascii(text)
