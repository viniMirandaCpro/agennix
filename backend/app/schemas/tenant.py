"""Entrada/saida das configuracoes do estabelecimento (so administrador)."""
from flask_restful import abort

from app.schemas import parse_int


def dump_tenant_settings(tenant):
    return {"sms_enabled": tenant.sms_enabled, "cancel_min_hours": tenant.cancel_min_hours}


def load_tenant_settings(data):
    out = {}
    if "sms_enabled" in data:
        if not isinstance(data["sms_enabled"], bool):
            abort(400, message="'sms_enabled' deve ser verdadeiro ou falso")
        out["sms_enabled"] = data["sms_enabled"]
    if "cancel_min_hours" in data:
        hours = parse_int(data["cancel_min_hours"], "cancel_min_hours")
        if not 0 <= hours <= 168:
            abort(400, message="Antecedência deve ficar entre 0 e 168 horas")
        out["cancel_min_hours"] = hours
    return out
