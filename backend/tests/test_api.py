import hashlib
import hmac
import json
import pytest
from django.db import IntegrityError
from django.test import override_settings
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.ai.models import AISettings
from apps.automation.models import CommentReply
from apps.common.crypto import decrypt_secret, encrypt_secret, verify_meta_signature
from apps.organizations.models import Organization


@pytest.mark.django_db
def test_register_provisions_workspace_and_suggest_mode():
    client = APIClient()
    resp = client.post(
        "/api/v1/auth/register/",
        {"email": "owner@example.com", "password": "StrongPassword123!", "organization_name": "Acme Shop", "display_name": "Alex"},
        format="json",
    )
    assert resp.status_code == 201
    assert "access" in resp.data
    assert resp.data["user"]["display_name"] == "Alex"
    org = Organization.objects.get(id=resp.data["organization"]["id"])
    ai_cfg = AISettings.objects.get(organization=org)
    assert ai_cfg.automation_mode == "suggest"
    assert ai_cfg.auto_mode_confirmed_at is None


@pytest.mark.django_db
def test_required_endpoints_authenticated():
    client = APIClient()
    reg = client.post(
        "/api/v1/auth/register/",
        {"email": "tester@example.com", "password": "StrongPassword123!", "organization_name": "Test Org"},
        format="json",
    )
    token = reg.data["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    assert client.get("/api/v1/analytics/overview/").status_code == 200
    assert client.get("/api/v1/analytics/usage/").status_code == 200
    assert client.get("/api/v1/analytics/conversations/").status_code == 200
    assert client.get("/api/v1/automation/rules/").status_code == 200
    assert client.get("/api/v1/billing/invoices/").status_code == 200
    assert client.get("/api/v1/conversations/").status_code == 200
    assert client.get("/api/v1/instagram/status/").status_code == 200
    assert client.get("/api/v1/notifications/").status_code == 200


@override_settings(DEBUG=True)
def test_fernet_token_encryption_roundtrip():
    secret = "IGQVJTestAccessTokenValue"
    encrypted = encrypt_secret(secret)
    assert encrypted != secret
    assert decrypt_secret(encrypted) == secret


def test_meta_webhook_hmac_verification():
    body = json.dumps({"object": "instagram"}).encode("utf-8")
    app_secret = "test_meta_secret"
    sig = "sha256=" + hmac.new(app_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    assert verify_meta_signature(body, sig, app_secret) is True
    assert verify_meta_signature(body, "sha256=invalid", app_secret) is False


@pytest.mark.django_db
def test_comment_reply_unique_constraint():
    user = User.objects.create_user(email="u@example.com", password="Password123!")
    org = Organization.objects.create(name="Org", slug="org-unique-test", owner=user)
    CommentReply.objects.create(organization=org, external_comment_id="cmt_123", reply_text="Thanks!")
    with pytest.raises(IntegrityError):
        CommentReply.objects.create(organization=org, external_comment_id="cmt_123", reply_text="Duplicate!")


@override_settings(
    GOOGLE_GMAIL_CLIENT_ID="",
    GOOGLE_GMAIL_CLIENT_SECRET="",
    GOOGLE_GMAIL_REFRESH_TOKEN="",
)
def test_gmail_api_backend_requires_credentials():
    from django.core.mail import EmailMessage
    from apps.common.gmail_backend import GmailAPIEmailBackend

    msg = EmailMessage("Subject", "Body", "sender@example.com", ["to@example.com"])
    with pytest.raises(RuntimeError):
        GmailAPIEmailBackend(fail_silently=False).send_messages([msg])
    assert GmailAPIEmailBackend(fail_silently=True).send_messages([msg]) == 0
