import hashlib
import hmac
import json
from datetime import timedelta
from urllib.parse import parse_qs, urlparse
import httpx
import pytest
from django.db import IntegrityError
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.ai.models import AISettings
from apps.automation.models import CommentReply
from apps.common.crypto import decrypt_secret, encrypt_secret, sha256_hex, verify_meta_signature
from apps.conversations.models import Conversation, Message
from apps.instagram.models import InstagramAccount, InstagramOAuthState
from apps.organizations.models import Organization


def _register_user_and_client(email="owner@example.com", org_name="Acme Shop"):
    client = APIClient()
    resp = client.post(
        "/api/v1/auth/register/",
        {"email": email, "password": "StrongPassword123!", "organization_name": org_name, "display_name": "Alex"},
        format="json",
    )
    assert resp.status_code == 201
    token = resp.data["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    org = Organization.objects.get(id=resp.data["organization"]["id"])
    user = User.objects.get(email=email)
    return client, user, org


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
    client, _, _ = _register_user_and_client(email="tester@example.com", org_name="Test Org")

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


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_ID="1543255497616673",
    META_APP_SECRET="meta_test_secret",
    META_LOGIN_CONFIG_ID="2119547082011377",
    INSTAGRAM_REDIRECT_URI="https://instapilot-api.onrender.com/api/v1/instagram/callback/",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_unified_login_oauth_url_and_state_persistence():
    client, user, org = _register_user_and_client(email="oauth@example.com", org_name="OAuth Shop")
    resp = client.get("/api/v1/instagram/connect/")
    assert resp.status_code == 200
    auth_url = resp.data["authorization_url"]
    state = resp.data["state"]

    parsed = urlparse(auth_url)
    qs = parse_qs(parsed.query)
    assert parsed.scheme == "https"
    assert parsed.netloc == "www.facebook.com"
    assert parsed.path == "/dialog/oauth"
    assert qs["client_id"] == ["1543255497616673"]
    assert qs["config_id"] == ["2119547082011377"]
    assert qs["redirect_uri"] == ["https://instapilot-api.onrender.com/api/v1/instagram/callback/"]
    assert qs["response_type"] == ["code"]
    assert qs["state"] == [state]

    saved_state = InstagramOAuthState.objects.get(state_hash=sha256_hex(state))
    assert saved_state.user == user
    assert saved_state.organization == org
    assert saved_state.consumed_at is None


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_ID="1543255497616673",
    META_APP_SECRET="meta_test_secret",
    META_LOGIN_CONFIG_ID="2119547082011377",
    INSTAGRAM_REDIRECT_URI="https://instapilot-api.onrender.com/api/v1/instagram/callback/",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
    FRONTEND_URL="https://instapilot-web.onrender.com",
)
def test_unified_login_state_validation_and_replay_protection():
    client, _, _ = _register_user_and_client(email="replay@example.com", org_name="Replay Shop")
    # Invalid state rejected
    bad_resp = client.get("/api/v1/instagram/callback/?code=abc&state=forged_state")
    assert bad_resp.status_code == 302
    assert "error=invalid_state" in bad_resp["Location"]

    # Expired state rejected
    connect_resp = client.get("/api/v1/instagram/connect/")
    raw_state = connect_resp.data["state"]
    InstagramOAuthState.objects.filter(state_hash=sha256_hex(raw_state)).update(
        expires_at=timezone.now() - timedelta(minutes=1)
    )
    expired_resp = client.post(
        "/api/v1/instagram/callback/",
        {"code": "abc", "state": raw_state},
        format="json",
    )
    assert expired_resp.status_code == 400
    assert "expired" in expired_resp.data["detail"].lower()


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_ID="1543255497616673",
    META_APP_SECRET="meta_test_secret",
    META_LOGIN_CONFIG_ID="2119547082011377",
    INSTAGRAM_REDIRECT_URI="https://instapilot-api.onrender.com/api/v1/instagram/callback/",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
    FRONTEND_URL="https://instapilot-web.onrender.com",
)
def test_unified_login_callback_token_exchange_single_and_multi_account(monkeypatch):
    client, user, org = _register_user_and_client(email="meta@example.com", org_name="Meta Biz")
    state = client.get("/api/v1/instagram/connect/").data["state"]

    recorded_calls = []

    def mock_request(method, url, headers=None, params=None, json=None, timeout=None):
        recorded_calls.append((method, url, params))
        req = httpx.Request(method, url)
        if url.endswith("/oauth/access_token"):
            assert params["client_id"] == "1543255497616673"
            assert params["client_secret"] == "meta_test_secret"
            assert params["code"] == "meta_auth_code_1"
            return httpx.Response(200, request=req, json={"access_token": "SUAT_SECRET_TOKEN", "expires_in": 5184000})
        if url.endswith("/me"):
            assert headers["Authorization"] == "Bearer SUAT_SECRET_TOKEN"
            return httpx.Response(200, request=req, json={"id": "sys_user_99", "client_business_id": "biz_777"})
        if url.endswith("/me/assigned_instagram_accounts"):
            return httpx.Response(
                200,
                request=req,
                json={"data": [{"id": "178414000011111", "username": "instapilot_shop"}]},
            )
        if url.endswith("/178414000011111"):
            return httpx.Response(
                200,
                request=req,
                json={"id": "178414000011111", "username": "instapilot_shop", "name": "InstaPilot Shop", "followers_count": 4200},
            )
        if url.endswith("/178414000011111/subscribed_apps"):
            return httpx.Response(200, request=req, json={"success": True})
        raise AssertionError(f"Unexpected Meta Graph URL: {url}")

    monkeypatch.setattr(httpx, "request", mock_request)

    cb = client.get(f"/api/v1/instagram/callback/?code=meta_auth_code_1&state={state}")
    assert cb.status_code == 302
    assert "connected=1" in cb["Location"]
    assert "instapilot_shop" in cb["Location"]
    assert "SUAT_SECRET_TOKEN" not in cb["Location"]

    account = InstagramAccount.objects.get(organization=org, ig_user_id="178414000011111")
    assert account.username == "instapilot_shop"
    assert account.client_business_id == "biz_777"
    assert account.webhook_subscribed is True
    assert decrypt_secret(account.encrypted_access_token) == "SUAT_SECRET_TOKEN"

    # Replay attempt of the same state must fail
    replay = client.get(f"/api/v1/instagram/callback/?code=meta_auth_code_1&state={state}")
    assert replay.status_code == 302
    assert "error=invalid_state" in replay["Location"]

    # Listing accounts never exposes encrypted or plaintext tokens
    listed = client.get("/api/v1/instagram/accounts/")
    assert listed.status_code == 200
    serialized = json.dumps(listed.data)
    assert "SUAT_SECRET_TOKEN" not in serialized
    assert "encrypted_access_token" not in serialized

    # Multi-account flow returns selection_id and connects selected account(s)
    state2 = client.get("/api/v1/instagram/connect/").data["state"]

    def mock_multi_request(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        if url.endswith("/oauth/access_token"):
            return httpx.Response(200, request=req, json={"access_token": "SUAT_MULTI_TOKEN"})
        if url.endswith("/me"):
            return httpx.Response(200, request=req, json={"id": "sys_user_99", "client_business_id": "biz_888"})
        if url.endswith("/me/assigned_instagram_accounts"):
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {"id": "178414000022222", "username": "brand_one"},
                        {"id": "178414000033333", "username": "brand_two"},
                    ]
                },
            )
        if url.endswith("/178414000022222"):
            return httpx.Response(200, request=req, json={"id": "178414000022222", "username": "brand_one"})
        if url.endswith("/178414000033333"):
            return httpx.Response(200, request=req, json={"id": "178414000033333", "username": "brand_two"})
        if url.endswith("/subscribed_apps"):
            return httpx.Response(200, request=req, json={"success": True})
        raise AssertionError(f"Unexpected Meta Graph URL: {url}")

    monkeypatch.setattr(httpx, "request", mock_multi_request)
    multi_cb = client.get(f"/api/v1/instagram/callback/?code=meta_auth_code_2&state={state2}")
    assert multi_cb.status_code == 302
    assert "selection_id=" in multi_cb["Location"]
    sel_id = parse_qs(urlparse(multi_cb["Location"]).query)["selection_id"][0]

    sel_detail = client.get(f"/api/v1/instagram/selections/{sel_id}/")
    assert sel_detail.status_code == 200
    assert len(sel_detail.data["accounts"]) == 2
    assert "SUAT_MULTI_TOKEN" not in json.dumps(sel_detail.data)

    pick = client.post(
        f"/api/v1/instagram/selections/{sel_id}/connect/",
        {"ig_user_ids": ["178414000033333"]},
        format="json",
    )
    assert pick.status_code == 201
    assert InstagramAccount.objects.filter(organization=org, ig_user_id="178414000033333", status="connected").exists()
    assert not InstagramAccount.objects.filter(organization=org, ig_user_id="178414000022222").exists()


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_SECRET="webhook_secret_123",
    INSTAGRAM_WEBHOOK_VERIFY_TOKEN="verify_token_abc",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_webhook_verify_receive_deduplicate_and_send_sync_messages(monkeypatch):
    client, _, org = _register_user_and_client(email="msg@example.com", org_name="Msg Org")
    account = InstagramAccount.objects.create(
        organization=org,
        ig_user_id="178414000055555",
        client_business_id="biz_555",
        username="msg_brand",
        encrypted_access_token=encrypt_secret("SUAT_MSG_TOKEN"),
        status="connected",
    )

    # 1. Webhook verification
    verify_ok = client.get("/api/v1/webhooks/instagram/?hub.mode=subscribe&hub.verify_token=verify_token_abc&hub.challenge=987654")
    assert verify_ok.status_code == 200
    assert verify_ok.content == b"987654"
    verify_bad = client.get("/api/v1/webhooks/instagram/?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=987654")
    assert verify_bad.status_code == 403

    # 2. Signed incoming DM webhook persists conversation & message without duplicates
    webhook_payload = {
        "object": "instagram",
        "entry": [
            {
                "id": "178414000055555",
                "messaging": [
                    {
                        "sender": {"id": "cust_igsid_1"},
                        "recipient": {"id": "178414000055555"},
                        "message": {"mid": "mid.unique.1", "text": "Hi, what are your prices?"},
                    }
                ],
            }
        ],
    }
    raw_body = json.dumps(webhook_payload).encode("utf-8")
    sig = "sha256=" + hmac.new(b"webhook_secret_123", raw_body, hashlib.sha256).hexdigest()

    wh_resp = client.post(
        "/api/v1/webhooks/instagram/",
        data=raw_body,
        content_type="application/json",
        HTTP_X_HUB_SIGNATURE_256=sig,
    )
    assert wh_resp.status_code == 200
    # Replay same webhook body -> deduplicated
    wh_replay = client.post(
        "/api/v1/webhooks/instagram/",
        data=raw_body,
        content_type="application/json",
        HTTP_X_HUB_SIGNATURE_256=sig,
    )
    assert wh_replay.status_code == 200

    conv = Conversation.objects.get(organization=org, instagram_account=account, customer_ig_id="cust_igsid_1")
    assert Message.objects.filter(conversation=conv, external_message_id="mid.unique.1").count() == 1

    # 3. Sending reply hits graph.facebook.com/{version}/{ig_user_id}/messages
    def mock_graph(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        if method == "POST" and url == "https://graph.facebook.com/v22.0/178414000055555/messages":
            assert headers["Authorization"] == "Bearer SUAT_MSG_TOKEN"
            assert json == {"recipient": {"id": "cust_igsid_1"}, "message": {"text": "Plans start at $0!"}}
            return httpx.Response(200, request=req, json={"recipient_id": "cust_igsid_1", "message_id": "mid.out.1"})
        if method == "GET" and url == "https://graph.facebook.com/v22.0/178414000055555/conversations":
            assert params["platform"] == "instagram"
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {
                            "id": "conv_meta_1",
                            "participants": {"data": [{"id": "cust_igsid_2", "username": "alice_ig", "name": "Alice"}]},
                            "messages": {
                                "data": [
                                    {
                                        "id": "mid.sync.1",
                                        "message": "Do you ship internationally?",
                                        "from": {"id": "cust_igsid_2", "username": "alice_ig"},
                                        "created_time": "2026-12-22T12:00:00+0000",
                                    }
                                ]
                            },
                        }
                    ]
                },
            )
        raise AssertionError(f"Unexpected Graph call: {method} {url}")

    monkeypatch.setattr(httpx, "request", mock_graph)

    send_resp = client.post(
        f"/api/v1/conversations/{conv.id}/messages/",
        {"body": "Plans start at $0!"},
        format="json",
    )
    assert send_resp.status_code == 201
    assert send_resp.data["delivery_status"] == "delivered"

    # 4. Syncing incoming DMs stores new conversation & message in PostgreSQL
    sync_resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {}, format="json")
    assert sync_resp.status_code == 200
    assert sync_resp.data["conversations_synced"] == 1
    assert sync_resp.data["messages_created"] == 1
    synced_conv = Conversation.objects.get(organization=org, customer_ig_id="cust_igsid_2")
    assert synced_conv.customer_username == "alice_ig"
    assert Message.objects.filter(conversation=synced_conv, external_message_id="mid.sync.1").exists()


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_ID="1543255497616673",
    META_APP_SECRET="meta_super_secret_value",
    META_LOGIN_CONFIG_ID="2119547082011377",
    INSTAGRAM_REDIRECT_URI="https://instapilot-api.onrender.com/api/v1/instagram/callback/",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
    FRONTEND_URL="https://instapilot-web.onrender.com",
)
def test_callback_handles_meta_api_failure_without_500_or_secret_leaks(monkeypatch, caplog):
    client, _, _ = _register_user_and_client(email="metaerr@example.com", org_name="Meta Err Org")
    state = client.get("/api/v1/instagram/connect/").data["state"]

    def mock_fail(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(
            400,
            request=req,
            json={"error": {"message": "Invalid verification code format.", "type": "OAuthException", "code": 100}},
        )

    monkeypatch.setattr(httpx, "request", mock_fail)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.get(f"/api/v1/instagram/callback/?code=secret_auth_code_xyz&state={state}")

    assert resp.status_code == 302
    assert "error=token_exchange_failed" in resp["Location"]
    log_text = caplog.text
    assert "secret_auth_code_xyz" not in log_text
    assert state not in log_text
    assert "meta_super_secret_value" not in log_text


@pytest.mark.django_db
@override_settings(
    DEBUG=False,
    FIELD_ENCRYPTION_KEY="",
    META_APP_ID="1543255497616673",
    META_APP_SECRET="meta_super_secret_value",
    META_LOGIN_CONFIG_ID="2119547082011377",
    INSTAGRAM_REDIRECT_URI="https://instapilot-api.onrender.com/api/v1/instagram/callback/",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
    FRONTEND_URL="https://instapilot-web.onrender.com",
)
def test_callback_handles_missing_encryption_key_without_500(monkeypatch, caplog):
    client, _, _ = _register_user_and_client(email="encerr@example.com", org_name="Enc Err Org")
    status_resp = client.get("/api/v1/instagram/status/")
    assert status_resp.status_code == 200
    assert "FIELD_ENCRYPTION_KEY" in status_resp.data["missing_env"]
    assert status_resp.data["configured"] is False

    state = client.get("/api/v1/instagram/connect/").data["state"]

    def mock_ok(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        if url.endswith("/oauth/access_token"):
            return httpx.Response(200, request=req, json={"access_token": "SUAT_NEVER_LOG_ME"})
        if url.endswith("/me"):
            return httpx.Response(200, request=req, json={"id": "sys_1", "client_business_id": "biz_1"})
        if url.endswith("/me/assigned_instagram_accounts"):
            return httpx.Response(200, request=req, json={"data": [{"id": "178414000099999", "username": "enc_test"}]})
        if url.endswith("/178414000099999"):
            return httpx.Response(200, request=req, json={"id": "178414000099999", "username": "enc_test"})
        if url.endswith("/subscribed_apps"):
            return httpx.Response(200, request=req, json={"success": True})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(httpx, "request", mock_ok)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.get(f"/api/v1/instagram/callback/?code=code_enc_1&state={state}")

    assert resp.status_code == 302
    assert "error=encryption_error" in resp["Location"]
    assert "SUAT_NEVER_LOG_ME" not in caplog.text
    assert "SUAT_NEVER_LOG_ME" not in resp["Location"]


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_ID="1543255497616673",
    META_APP_SECRET="meta_super_secret_value",
    META_LOGIN_CONFIG_ID="2119547082011377",
    INSTAGRAM_REDIRECT_URI="https://instapilot-api.onrender.com/api/v1/instagram/callback/",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
    FRONTEND_URL="https://instapilot-web.onrender.com",
)
def test_callback_handles_database_error_and_long_profile_url_without_500(monkeypatch):
    from django.db import DatabaseError

    client, _, org = _register_user_and_client(email="dberr@example.com", org_name="DB Err Org")
    state = client.get("/api/v1/instagram/connect/").data["state"]
    long_cdn_url = "https://scontent.cdninstagram.com/v/t51.2885-19/" + ("a" * 350) + ".jpg"

    def mock_meta(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        if url.endswith("/oauth/access_token"):
            return httpx.Response(200, request=req, json={"access_token": "SUAT_DB_TOKEN"})
        if url.endswith("/me"):
            # Simulate non-fatal business_id permission quirk
            return httpx.Response(403, request=req, json={"error": {"message": "Permission denied", "code": 200}})
        if url.endswith("/me/assigned_instagram_accounts"):
            return httpx.Response(200, request=req, json={"data": [{"id": "178414000088888", "username": "long_url_shop"}]})
        if url.endswith("/178414000088888"):
            return httpx.Response(200, request=req, json={"id": "178414000088888", "username": "long_url_shop", "profile_picture_url": long_cdn_url})
        if url.endswith("/subscribed_apps"):
            return httpx.Response(200, request=req, json={"success": True})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(httpx, "request", mock_meta)

    # First verify non-fatal client_business_id error + long CDN URL succeeds cleanly
    ok_resp = client.get(f"/api/v1/instagram/callback/?code=code_ok_long&state={state}")
    assert ok_resp.status_code == 302
    assert "connected=1" in ok_resp["Location"]
    assert InstagramAccount.objects.filter(organization=org, ig_user_id="178414000088888").exists()

    # Now verify DatabaseError during persistence redirects cleanly instead of 500
    state2 = client.get("/api/v1/instagram/connect/").data["state"]

    def raise_db_error(*_args, **_kwargs):
        raise DatabaseError("simulated postgres error")

    monkeypatch.setattr(InstagramAccount.objects, "update_or_create", raise_db_error)
    db_resp = client.get(f"/api/v1/instagram/callback/?code=code_db_fail&state={state2}")
    assert db_resp.status_code == 302
    assert "error=database_error" in db_resp["Location"]
