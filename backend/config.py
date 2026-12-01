"""Configuracao da aplicacao por ambiente, lida do .env."""
import os

from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev")
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL")
    CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",")
    SESSION_COOKIE_SAMESITE = os.environ.get("SESSION_COOKIE_SAMESITE", "Lax")
    # A string "False" do .env seria truthy; compara explicitamente.
    SESSION_COOKIE_SECURE = os.environ.get("SESSION_COOKIE_SECURE", "False") == "True"
    ERROR_404_HELP = False
    SMSMAIS_TOKEN = os.environ.get("SMSMAIS_TOKEN", "")
    REMINDER_HOURS_BEFORE = int(os.environ.get("REMINDER_HOURS_BEFORE", 2))
    RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
    MAIL_FROM = os.environ.get("MAIL_FROM", "")
    # base dos links enviados ao cliente (/c/<codigo>)
    FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000").rstrip("/")


class DevConfig(Config):
    DEBUG = True


class ProdConfig(Config):
    pass


class TestConfig(Config):
    TESTING = True
    # Testes nao dependem do backend/.env nem usam credencial real
    SMSMAIS_TOKEN = ""
    RESEND_API_KEY = ""
    MAIL_FROM = ""
    FRONTEND_URL = "http://localhost:3000"
    REMINDER_HOURS_BEFORE = 2
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "TEST_DATABASE_URL",
        "postgresql+psycopg2://agennix:agennix@localhost:5432/agennix_test",
    )
