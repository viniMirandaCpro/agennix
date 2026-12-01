"""`flask seed`: estabelecimento de demonstracao (idempotente pelo slug).
`flask create-tenant`: novo estabelecimento + administrador."""
import re
from decimal import Decimal

import click

from app.extensions import db
from app.models import Professional, Service, Tenant, User
from app.models.working_hours import default_week


@click.command("seed")
def seed_command():
    if Tenant.query.filter_by(slug="demo").first():
        click.echo("Seed ja aplicado (tenant 'demo' existe).")
        return

    tenant = Tenant(name="Barbearia Demo", slug="demo", segment="barbearia")
    db.session.add(tenant)
    db.session.flush()

    carlos, marina = (
        Professional(tenant_id=tenant.id, name=name, working_hours=default_week(tenant.id))
        for name in ("Carlos", "Marina")
    )
    db.session.add_all([carlos, marina])

    # Um login por perfil (Historia 5.5); Carlos ve so a propria agenda
    for name, email, role, professional in (
        ("Administrador", "admin@agennix.dev", "administrador", None),
        ("Atendente", "atendente@agennix.dev", "atendente", None),
        ("Carlos", "carlos@agennix.dev", "profissional", carlos),
    ):
        user = User(tenant_id=tenant.id, name=name, email=email, role=role, professional=professional)
        user.set_password("agennix123")
        db.session.add(user)

    for name, minutes, price in (
        ("Corte", 30, "45.00"),
        ("Barba", 30, "35.00"),
        ("Corte + Barba", 60, "70.00"),
    ):
        db.session.add(
            Service(tenant_id=tenant.id, name=name, duration_minutes=minutes, price=Decimal(price))
        )

    db.session.commit()
    click.echo(
        "Seed aplicado: logins admin@, atendente@ e carlos@agennix.dev / agennix123,"
        " link publico /agendar/demo"
    )


SEGMENTS = ("barbearia", "salao", "clinica", "estudio", "consultorio", "outro")


@click.command("create-tenant")
@click.option("--name", required=True, help="Nome do estabelecimento")
@click.option("--slug", required=True, help="URL publica: /agendar/<slug>")
@click.option("--segment", type=click.Choice(SEGMENTS), default="outro", show_default=True)
@click.option("--admin-email", required=True)
@click.option("--admin-name", default="Administrador", show_default=True)
@click.password_option("--admin-password", help="Senha do administrador (pergunta se omitida)")
def create_tenant_command(name, slug, segment, admin_email, admin_name, admin_password):
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
        raise click.UsageError("slug deve ter so minusculas, numeros e hifens.")
    if Tenant.query.filter_by(slug=slug).first():
        raise click.UsageError(f"slug '{slug}' ja existe.")
    if User.query.filter_by(email=admin_email).first():
        raise click.UsageError(f"email '{admin_email}' ja esta em uso (e unico global).")

    tenant = Tenant(name=name, slug=slug, segment=segment)
    db.session.add(tenant)
    db.session.flush()
    admin = User(tenant_id=tenant.id, name=admin_name, email=admin_email, role="administrador")
    admin.set_password(admin_password)
    db.session.add(admin)
    db.session.commit()
    click.echo(f"Tenant '{slug}' criado. Admin: {admin_email}. Link publico: /agendar/{slug}")
