import os
import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from .base import *  # noqa: F401,F403

DEBUG = False

# Refuse to boot production with an insecure fallback secret.
if not os.environ.get("DJANGO_SECRET_KEY"):
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]

# Require persistent PostgreSQL via DATABASE_URL (never fall back to SQLite in production).
_database_url = os.environ.get("DATABASE_URL", "").strip()
if not _database_url:
    raise ImproperlyConfigured("DATABASE_URL must be set to a PostgreSQL connection string in production.")

_ssl_require = os.environ.get("DB_SSL_REQUIRE", "true").lower() == "true"
DATABASES = {
    "default": dj_database_url.parse(
        _database_url,
        conn_max_age=600,
        conn_health_checks=True,
        ssl_require=_ssl_require,
    )
}

# Accept custom hostnames from DJANGO_ALLOWED_HOSTS and auto-include Render's assigned hostname.
ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",")
    if h.strip() and h.strip() not in ("localhost", "127.0.0.1")
]
_render_host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
if _render_host and _render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_render_host)

# Ensure Render HTTPS proxy handling and exempt internal HTTP health check from SSL redirect.
SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "true").lower() == "true"
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
USE_X_FORWARDED_HOST = True

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
REFRESH_COOKIE_SECURE = True
REFRESH_COOKIE_SAMESITE = "None"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
X_FRAME_OPTIONS = "DENY"

# Ensure no localhost fallbacks remain active in production CORS/CSRF settings.
CORS_ALLOWED_ORIGINS = [
    o.strip().rstrip("/")
    for o in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if o.strip() and "localhost" not in o and "127.0.0.1" not in o
]
CSRF_TRUSTED_ORIGINS = [
    o.strip().rstrip("/")
    for o in (os.environ.get("CSRF_TRUSTED_ORIGINS") or os.environ.get("DJANGO_CSRF_TRUSTED_ORIGINS", "")).split(",")
    if o.strip() and "localhost" not in o and "127.0.0.1" not in o
]
if os.environ.get("FRONTEND_URL"):
    _frontend = os.environ["FRONTEND_URL"].strip().rstrip("/")
    if _frontend and _frontend not in CORS_ALLOWED_ORIGINS:
        CORS_ALLOWED_ORIGINS.append(_frontend)
    if _frontend and _frontend not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(_frontend)
