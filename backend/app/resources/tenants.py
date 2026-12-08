"""Configuracoes do estabelecimento do login: SMS opcional e antecedencia de cancelamento.

Acesso restrito ao perfil Administrador.
"""
from flask_login import current_user, login_required
from flask_restful import Resource

from app.auth.rbac import roles_required
from app.extensions import db
from app.models import Tenant
from app.schemas import json_body
from app.schemas.tenant import dump_tenant_settings, load_tenant_settings


class TenantSettings(Resource):
    method_decorators = [roles_required("administrador"), login_required]

    def get(self):
        return dump_tenant_settings(db.session.get(Tenant, current_user.tenant_id))

    def patch(self):
        tenant = db.session.get(Tenant, current_user.tenant_id)
        for field, value in load_tenant_settings(json_body()).items():
            setattr(tenant, field, value)
        db.session.commit()
        return dump_tenant_settings(tenant)
