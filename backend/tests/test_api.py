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


def _create_connected_ig_account(org, *, ig_user_id="178414000012345", username="sync_shop", token="SUAT_SYNC_SECRET"):
    from apps.common.crypto import encrypt_secret

    return InstagramAccount.objects.create(
        organization=org,
        ig_user_id=ig_user_id,
        client_business_id="biz_sync_1",
        username=username,
        encrypted_access_token=encrypt_secret(token),
        status="connected",
        auth_provider="meta_unified",
        webhook_subscribed=False,
    )


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_permission_error_preserves_account_and_returns_hint(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="syncperm@example.com", org_name="Sync Perm Org")
    account = _create_connected_ig_account(org, token="SUAT_PERM_NEVER_LOG")

    def mock_perm_denied(method, url, headers=None, params=None, json=None, timeout=None):
        assert url.startswith("https://graph.facebook.com/v22.0/")
        assert params and params.get("platform") == "instagram"
        req = httpx.Request(method, url)
        return httpx.Response(
            403,
            request=req,
            json={
                "error": {
                    "message": "Requires instagram_manage_messages permission to manage the object",
                    "type": "OAuthException",
                    "code": 200,
                    "error_subcode": 2207013,
                    "fbtrace_id": "TRACE_PERM_1",
                }
            },
        )

    monkeypatch.setattr(httpx, "request", mock_perm_denied)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 403
    assert resp.data["error_code"] == 200
    assert resp.data["error_subcode"] == 2207013
    assert resp.data["error_type"] == "permission_denied"
    assert "instagram_manage_messages" in resp.data["hint"]
    assert "SUAT_PERM_NEVER_LOG" not in str(resp.data)
    assert "SUAT_PERM_NEVER_LOG" not in caplog.text
    account.refresh_from_db()
    assert account.status == "connected"


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_invalid_token_marks_expired_without_leaking_secret(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="synctok@example.com", org_name="Sync Tok Org")
    account = _create_connected_ig_account(org, token="SUAT_EXPIRED_SECRET")

    def mock_invalid_token(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(
            401,
            request=req,
            json={
                "error": {
                    "message": "Error validating access token: Session has expired.",
                    "type": "OAuthException",
                    "code": 190,
                    "error_subcode": 463,
                }
            },
        )

    monkeypatch.setattr(httpx, "request", mock_invalid_token)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 401
    assert resp.data["error_code"] == 190
    assert resp.data["error_subcode"] == 463
    assert resp.data["error_type"] == "token_invalid"
    assert "SUAT_EXPIRED_SECRET" not in str(resp.data)
    assert "SUAT_EXPIRED_SECRET" not in caplog.text
    account.refresh_from_db()
    assert account.status == "expired"


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_wrong_account_id_returns_400_and_keeps_account_connected(monkeypatch):
    client, _, org = _register_user_and_client(email="syncbadid@example.com", org_name="Sync Bad ID Org")
    account = _create_connected_ig_account(org, ig_user_id="999999999999", token="SUAT_BADID_SECRET")

    def mock_bad_object(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(
            400,
            request=req,
            json={
                "error": {
                    "message": "Unsupported get request. Object with ID '999999999999' does not exist.",
                    "type": "GraphMethodException",
                    "code": 100,
                    "error_subcode": 33,
                }
            },
        )

    monkeypatch.setattr(httpx, "request", mock_bad_object)
    resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 400
    assert resp.data["error_code"] == 100
    assert resp.data["error_subcode"] == 33
    assert resp.data["error_type"] == "invalid_object_or_parameter"
    assert "Professional Account ID" in resp.data["hint"]
    account.refresh_from_db()
    assert account.status == "connected"


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_meta_5xx_returns_502_with_safe_logs(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="sync5xx@example.com", org_name="Sync 5xx Org")
    account = _create_connected_ig_account(org, token="SUAT_5XX_SECRET")

    def mock_server_err(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(
            500,
            request=req,
            json={"error": {"message": "Temporary Meta outage", "code": 2, "fbtrace_id": "TRACE_5XX"}},
        )

    monkeypatch.setattr(httpx, "request", mock_server_err)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 502
    assert resp.data["error_code"] == 2
    assert resp.data["meta_status"] == 500
    assert resp.data["fbtrace_id"] == "TRACE_5XX"
    assert "SUAT_5XX_SECRET" not in caplog.text
    account.refresh_from_db()
    assert account.status == "connected"


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_paginated_fallback_chronological_and_deduplicated(monkeypatch):
    client, _, org = _register_user_and_client(email="syncok@example.com", org_name="Sync OK Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000011111", token="SUAT_OK_SECRET")

    calls = []

    def mock_meta(method, url, headers=None, params=None, json=None, timeout=None):
        calls.append((url, params))
        req = httpx.Request(method, url)
        if url == "https://graph.facebook.com/v22.0/178414000011111/conversations":
            fields = (params or {}).get("fields", "")
            # Simulate nested messages field rejection -> triggers minimal-fields retry
            if "messages.limit(" in fields:
                return httpx.Response(
                    400,
                    request=req,
                    json={"error": {"message": "(#100) Tried accessing nonexisting field", "code": 100}},
                )
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {
                            "id": "conv_1",
                            "participants": {
                                "data": [
                                    {"id": "178414000011111", "username": "sync_shop"},
                                    {"id": "cust_1", "username": "alice"},
                                ]
                            },
                        }
                    ],
                    "paging": {
                        "next": "https://graph.facebook.com/v22.0/178414000011111/conversations?after=page2"
                    },
                },
            )
        if url.endswith("after=page2"):
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {
                            "id": "conv_2",
                            "participants": {
                                "data": [
                                    {"id": "178414000011111", "username": "sync_shop"},
                                    {"id": "cust_2", "username": "bob"},
                                ]
                            },
                        }
                    ]
                },
            )
        if url == "https://graph.facebook.com/v22.0/conv_1/messages":
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {
                            "id": "mid_2",
                            "message": "Thanks, shipping today!",
                            "from": {"id": "178414000011111"},
                            "created_time": "2026-01-10T10:05:00+0000",
                        },
                        {
                            "id": "mid_1",
                            "message": "Hi, is this in stock?",
                            "from": {"id": "cust_1"},
                            "created_time": "2026-01-10T10:00:00+0000",
                        },
                    ]
                },
            )
        if url == "https://graph.facebook.com/v22.0/conv_2/messages":
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {
                            "id": "mid_3",
                            "message": "Price please?",
                            "from": {"id": "cust_2"},
                            "created_time": "2026-01-11T12:00:00+0000",
                        }
                    ]
                },
            )
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(httpx, "request", mock_meta)
    first = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})
    assert first.status_code == 200
    assert first.data["conversations_synced"] == 2
    assert first.data["messages_created"] == 3
    assert first.data["pages_fetched"] == 2
    assert first.data["graph_api_version"] == "v22.0"

    conv1 = Conversation.objects.get(organization=org, external_thread_id="178414000011111:cust_1")
    msgs = list(Message.objects.filter(conversation=conv1).order_by("sent_at"))
    assert [m.external_message_id for m in msgs] == ["mid_1", "mid_2"]
    assert msgs[0].direction == "incoming"
    assert msgs[1].direction == "outgoing"
    assert conv1.last_message_preview == "Thanks, shipping today!"

    # Re-sync should deduplicate by external_message_id
    second = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})
    assert second.status_code == 200
    assert second.data["messages_created"] == 0


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_account_diagnostics_reports_permissions_id_match_and_webhooks_separately(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="diag@example.com", org_name="Diag Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000055555", token="SUAT_DIAG_SECRET")

    def mock_diag(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        if url.endswith("/me/permissions"):
            return httpx.Response(
                200,
                request=req,
                json={
                    "data": [
                        {"permission": "instagram_basic", "status": "granted"},
                        {"permission": "instagram_business_manage_messages", "status": "granted"},
                    ]
                },
            )
        if url.endswith("/me/assigned_instagram_accounts"):
            return httpx.Response(
                200,
                request=req,
                json={"data": [{"id": "178414000077777", "username": "other_shop"}]},
            )
        if url.endswith("/178414000055555/subscribed_apps"):
            return httpx.Response(
                200,
                request=req,
                json={"data": [{"id": "1543255497616673", "subscribed_fields": ["messages", "comments"]}]},
            )
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(httpx, "request", mock_diag)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.get(f"/api/v1/instagram/accounts/{account.id}/diagnostics/")

    assert resp.status_code == 200
    assert resp.data["graph_api_host"] == "https://graph.facebook.com"
    assert resp.data["token_valid"] is True
    assert resp.data["permissions"]["has_instagram_manage_messages"] is False
    assert resp.data["permissions"]["has_wrong_login_scope"] is True
    assert resp.data["assigned_account_check"]["matches_assigned_account"] is False
    assert resp.data["webhook_subscription"]["subscribed"] is True
    assert resp.data["webhook_subscription"]["subscribed_fields"] == ["comments", "messages"]
    assert len(resp.data["issues"]) == 2
    assert "SUAT_DIAG_SECRET" not in str(resp.data)
    assert "SUAT_DIAG_SECRET" not in caplog.text


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_handles_long_ids_duplicate_conversations_nul_and_bad_timestamp(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="synchard@example.com", org_name="Sync Hard Org")
    long_ig_id = "178414" + ("0" * 95)
    long_cust_id = "cust_" + ("9" * 95)
    account = _create_connected_ig_account(org, ig_user_id=long_ig_id, token="SUAT_HARD_SECRET")

    from apps.instagram.services import _normalize_external_id

    norm_thread_id = _normalize_external_id(f"{long_ig_id}:{long_cust_id}", 160)
    assert len(norm_thread_id) == 160

    # Pre-create TWO duplicate Conversation rows to verify MultipleObjectsReturned never happens
    Conversation.objects.create(
        organization=org,
        external_thread_id=norm_thread_id,
        instagram_account=account,
        customer_ig_id=long_cust_id[:128],
    )
    Conversation.objects.create(
        organization=org,
        external_thread_id=norm_thread_id,
        instagram_account=account,
        customer_ig_id=long_cust_id[:128],
    )

    long_mid_1 = "aWdfZAG1faXRlbToxOklHTWVzc2FnZQ" + ("X" * 190) + "_ONE"
    long_mid_2 = "aWdfZAG1faXRlbToxOklHTWVzc2FnZQ" + ("X" * 190) + "_TWO"
    private_dm_text = "PRIVATE_DM_SECRET_BODY_DO_NOT_LOG"

    def mock_meta(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(
            200,
            request=req,
            json={
                "data": [
                    {
                        "id": "conv_long_1",
                        "participants": {
                            "data": [
                                {"id": long_ig_id, "username": "sync_shop"},
                                {"id": long_cust_id, "username": "vip_customer"},
                            ]
                        },
                        "messages": {
                            "data": [
                                {
                                    "id": long_mid_1,
                                    "message": f"{private_dm_text}\x00",
                                    "from": {"id": long_cust_id},
                                    "created_time": "2026-99-99T00:00:00+00:00",
                                },
                                {
                                    "id": long_mid_2,
                                    "message": "Second long-mid message",
                                    "from": {"id": long_ig_id},
                                    "created_time": "2026-02-01T12:00:00+0000",
                                },
                            ]
                        },
                    }
                ]
            },
        )

    monkeypatch.setattr(httpx, "request", mock_meta)
    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 200
    assert resp.data["conversations_synced"] == 1
    assert resp.data["messages_created"] == 2
    assert private_dm_text not in caplog.text
    assert "SUAT_HARD_SECRET" not in caplog.text

    stored_msgs = Message.objects.filter(conversation__organization=org)
    assert stored_msgs.count() == 2
    for m in stored_msgs:
        assert len(m.external_message_id) <= 160
        assert "\x00" not in m.body

    # Re-sync must deduplicate distinct long IDs that share the same 160-char prefix
    resp2 = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})
    assert resp2.status_code == 200
    assert resp2.data["messages_created"] == 0


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_decryption_failure_returns_401_and_preserves_account(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="syncdec@example.com", org_name="Sync Dec Org")
    account = InstagramAccount.objects.create(
        organization=org,
        ig_user_id="178414000044444",
        username="corrupt_tok_shop",
        encrypted_access_token="not-a-valid-fernet-token!!!",
        status="connected",
        auth_provider="meta_unified",
    )

    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 401
    assert resp.data["error_type"] == "token_decryption_failed"
    assert "FIELD_ENCRYPTION_KEY" in resp.data["hint"]
    assert "not-a-valid-fernet-token" not in caplog.text
    account.refresh_from_db()
    assert account.status == "connected"


@pytest.mark.django_db
@override_settings(DEBUG=False, FIELD_ENCRYPTION_KEY="", INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_missing_encryption_key_in_prod_returns_503(caplog):
    client, _, org = _register_user_and_client(email="syncnoenv@example.com", org_name="Sync No Env Org")
    account = InstagramAccount.objects.create(
        organization=org,
        ig_user_id="178414000044445",
        username="no_key_shop",
        encrypted_access_token="gAAAAABsomeciphertext",
        status="connected",
        auth_provider="meta_unified",
    )

    with caplog.at_level("INFO", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 503
    assert resp.data["error_type"] == "encryption_error"
    assert "FIELD_ENCRYPTION_KEY" in resp.data["detail"]
    account.refresh_from_db()
    assert account.status == "connected"


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_database_error_and_secret_scrubbing(monkeypatch, caplog):
    from django.db import DatabaseError

    client, _, org = _register_user_and_client(email="syncdb@example.com", org_name="Sync DB Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000066666", token="EAAGVERYSECRETTOKEN12345")

    # 1) Verify secret scrubbing on Meta error messages
    def mock_leaky_error(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(
            400,
            request=req,
            json={
                "error": {
                    "message": "Bad call with access_token=EAAGVERYSECRETTOKEN12345 and Bearer TOPSECRETBEARER",
                    "code": 100,
                }
            },
        )

    monkeypatch.setattr(httpx, "request", mock_leaky_error)
    with caplog.at_level("INFO", logger="apps.instagram"):
        err_resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert err_resp.status_code == 400
    assert "EAAGVERYSECRETTOKEN12345" not in str(err_resp.data)
    assert "TOPSECRETBEARER" not in str(err_resp.data)
    assert "EAAGVERYSECRETTOKEN12345" not in caplog.text
    assert "TOPSECRETBEARER" not in caplog.text

    # 2) Verify DatabaseError during sync logs traceback and returns structured 503
    def mock_empty_ok(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        return httpx.Response(200, request=req, json={"data": []})

    def raise_db(*_args, **_kwargs):
        raise DatabaseError("simulated postgres failure")

    monkeypatch.setattr(httpx, "request", mock_empty_ok)
    monkeypatch.setattr(InstagramAccount, "save", raise_db)
    with caplog.at_level("ERROR", logger="apps.instagram"):
        db_resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert db_resp.status_code == 503
    assert db_resp.data["error_type"] == "database_error"
    assert "instagram.sync_messages_db_error" in caplog.text


@pytest.mark.django_db
@override_settings(DEBUG=True, INSTAGRAM_GRAPH_API_VERSION="v22.0")
def test_sync_messages_unexpected_exception_returns_structured_json_and_logs_traceback(monkeypatch, caplog):
    client, _, org = _register_user_and_client(email="syncunexp@example.com", org_name="Sync Unexp Org")
    account = _create_connected_ig_account(org, token="SUAT_UNEXP_SECRET")

    def boom(_account):
        raise RuntimeError("unexpected failure")

    monkeypatch.setattr("apps.instagram.views.sync_account_messages", boom)
    with caplog.at_level("ERROR", logger="apps.instagram"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/", {})

    assert resp.status_code == 500
    assert resp.data["error_type"] == "unexpected_sync_error"
    assert "RuntimeError" in resp.data["detail"]
    assert "instagram.sync_messages_unexpected_error" in caplog.text
    assert "SUAT_UNEXP_SECRET" not in str(resp.data)
    assert "SUAT_UNEXP_SECRET" not in caplog.text


def _sign_webhook(payload: dict, secret: str = "wh_auto_secret") -> tuple[bytes, str]:
    raw = json.dumps(payload).encode("utf-8")
    sig = "sha256=" + hmac.new(secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()
    return raw, sig


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_SECRET="wh_auto_secret",
    GEMINI_API_KEY="fake_gemini_key_for_unit_test",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_webhook_auto_reply_suggest_mode_generates_draft_without_sending(monkeypatch, caplog):
    from django.utils import timezone
    from apps.ai.models import AISettings
    from apps.knowledge.models import KnowledgeSource

    client, _, org = _register_user_and_client(email="whsuggest@example.com", org_name="WH Suggest Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000088111", token="SUAT_SUGGEST_TOK")
    account.webhook_subscribed = True
    account.save(update_fields=["webhook_subscribed"])

    ai_cfg, _ = AISettings.objects.get_or_create(organization=org)
    ai_cfg.automation_mode = "suggest"
    ai_cfg.business_name = "Glow Studio"
    ai_cfg.custom_instructions = "Always mention free shipping over $50."
    ai_cfg.save()
    KnowledgeSource.objects.create(organization=org, title="Shipping", content="Free shipping over $50 worldwide.", is_active=True)

    # Seed prior conversation message to verify history is passed to Gemini
    prior_conv = Conversation.objects.create(
        organization=org,
        instagram_account=account,
        external_thread_id="178414000088111:cust_s1",
        customer_ig_id="cust_s1",
    )
    Message.objects.create(
        conversation=prior_conv,
        external_message_id="mid_prior_1",
        sender_type="customer",
        direction="incoming",
        body="Hi there!",
        delivery_status="received",
    )

    seen_ai = {}

    def fake_generate(cfg, msg, snippets, history=None, **_kwargs):
        seen_ai["msg"] = msg
        seen_ai["snippets"] = snippets
        seen_ai["history"] = history
        return {"reply": "Free shipping is available over $50!", "input_tokens": 20, "output_tokens": 10, "latency_ms": 120, "model": "gemini-2.5-flash", "guarded": False}

    def fail_if_sent(*_args, **_kwargs):
        raise AssertionError("Suggest mode must NEVER send via Meta API!")

    monkeypatch.setattr("apps.webhooks.views.generate_reply", fake_generate)
    monkeypatch.setattr("apps.webhooks.views.send_dm_message", fail_if_sent)

    now_ms = int(timezone.now().timestamp() * 1000)
    raw, sig = _sign_webhook({
        "object": "instagram",
        "entry": [{
            "id": "178414000088111",
            "messaging": [{
                "sender": {"id": "cust_s1"},
                "recipient": {"id": "178414000088111"},
                "timestamp": now_ms,
                "message": {"mid": "mid_s1_new", "text": "PRIVATE_SUGGEST_QUESTION"},
            }],
        }],
    })
    with caplog.at_level("INFO", logger="apps.webhooks"):
        resp = client.post("/api/v1/webhooks/instagram/", data=raw, content_type="application/json", HTTP_X_HUB_SIGNATURE_256=sig)

    assert resp.status_code == 200
    assert seen_ai["msg"] == "PRIVATE_SUGGEST_QUESTION"
    assert any("Free shipping over $50" in s for s in seen_ai["snippets"])
    assert any("Hi there!" in h for h in (seen_ai["history"] or []))
    draft = Message.objects.get(conversation=prior_conv, sender_type="ai")
    assert draft.ai_suggestion_status == "pending"
    assert draft.delivery_status == "draft"
    assert "PRIVATE_SUGGEST_QUESTION" not in caplog.text
    assert "SUAT_SUGGEST_TOK" not in caplog.text


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_SECRET="wh_auto_secret",
    GEMINI_API_KEY="fake_gemini_key_for_unit_test",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_webhook_auto_mode_replies_deduplicates_skips_echoes_and_enforces_24h_window(monkeypatch, caplog):
    from datetime import timedelta
    from django.utils import timezone
    from apps.ai.models import AISettings
    from apps.automation.models import AutomationLog

    client, _, org = _register_user_and_client(email="whauto@example.com", org_name="WH Auto Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000088222", token="SUAT_AUTO_TOK")
    account.webhook_subscribed = True
    account.save(update_fields=["webhook_subscribed"])

    ai_cfg, _ = AISettings.objects.get_or_create(organization=org)
    ai_cfg.automation_mode = "auto"
    ai_cfg.auto_mode_confirmed_at = timezone.now()
    ai_cfg.save()

    # Verify dashboard status reports active=True when all requirements are met
    overview = client.get("/api/v1/analytics/overview/")
    assert overview.status_code == 200
    assert overview.data["auto_reply_status"]["active"] is True
    assert overview.data["auto_reply_status"]["blockers"] == []

    ai_calls = []
    send_calls = []

    def fake_generate(cfg, msg, snippets, history=None, **_kwargs):
        ai_calls.append(msg)
        return {"reply": "Automated Gemini reply!", "input_tokens": 12, "output_tokens": 6, "latency_ms": 95, "model": "gemini-2.5-flash", "guarded": False}

    def fake_send(token, ig_user_id, recipient_id, text, **_kwargs):
        send_calls.append((ig_user_id, recipient_id, text))
        return {"message_id": "mid_out_auto_1"}

    monkeypatch.setattr("apps.webhooks.views.generate_reply", fake_generate)
    monkeypatch.setattr("apps.webhooks.views.send_dm_message", fake_send)

    now_ms = int(timezone.now().timestamp() * 1000)
    old_ms = int((timezone.now() - timedelta(hours=30)).timestamp() * 1000)

    payload = {
        "object": "instagram",
        "entry": [{
            "id": "178414000088222",
            "messaging": [
                # Valid incoming DM -> should trigger AI + Meta send
                {"sender": {"id": "cust_a1"}, "recipient": {"id": "178414000088222"}, "timestamp": now_ms, "message": {"mid": "mid_auto_1", "text": "SECRET_DM_TEXT"}},
                # Echo -> skip
                {"sender": {"id": "cust_a1"}, "recipient": {"id": "178414000088222"}, "timestamp": now_ms, "message": {"mid": "mid_echo_1", "text": "echo", "is_echo": True}},
                # Self message -> skip
                {"sender": {"id": "178414000088222"}, "recipient": {"id": "cust_a1"}, "timestamp": now_ms, "message": {"mid": "mid_self_1", "text": "from me"}},
                # Outside 24-hour window -> save draft, do NOT send via Meta
                {"sender": {"id": "cust_old"}, "recipient": {"id": "178414000088222"}, "timestamp": old_ms, "message": {"mid": "mid_old_1", "text": "old message"}},
            ],
        }],
    }
    raw, sig = _sign_webhook(payload)
    with caplog.at_level("INFO", logger="apps.webhooks"):
        r1 = client.post("/api/v1/webhooks/instagram/", data=raw, content_type="application/json", HTTP_X_HUB_SIGNATURE_256=sig)
        # Same mid in a different envelope -> still deduplicated
        dup_raw, dup_sig = _sign_webhook({
            "object": "instagram",
            "entry": [{"id": "178414000088222", "messaging": [{"sender": {"id": "cust_a1"}, "recipient": {"id": "178414000088222"}, "timestamp": now_ms + 100, "message": {"mid": "mid_auto_1", "text": "SECRET_DM_TEXT"}}]}],
        })
        r2 = client.post("/api/v1/webhooks/instagram/", data=dup_raw, content_type="application/json", HTTP_X_HUB_SIGNATURE_256=dup_sig)

    assert r1.status_code == 200 and r2.status_code == 200
    assert send_calls == [("178414000088222", "cust_a1", "Automated Gemini reply!")]
    assert len(ai_calls) == 2  # mid_auto_1 and mid_old_1 (echo, self, and dup skipped)
    assert Message.objects.filter(external_message_id="mid_out_auto_1", sender_type="ai", delivery_status="delivered").exists()
    assert AutomationLog.objects.filter(organization=org, action="auto_dm_sent", status="succeeded").exists()
    assert AutomationLog.objects.filter(organization=org, action="auto_dm_skipped_window").exists()
    assert "SECRET_DM_TEXT" not in caplog.text
    assert "SUAT_AUTO_TOK" not in caplog.text


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    META_APP_SECRET="wh_auto_secret",
    GEMINI_API_KEY="fake_gemini_key_for_unit_test",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_webhook_auto_reply_failed_send_notifies_and_handles_transient_retry(monkeypatch):
    from django.utils import timezone
    from apps.ai.models import AISettings
    from apps.automation.models import AutomationLog
    from apps.instagram.services import MetaAPIError
    from apps.notifications.models import Notification

    client, _, org = _register_user_and_client(email="whfail@example.com", org_name="WH Fail Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000088333", token="SUAT_FAIL_TOK")
    ai_cfg, _ = AISettings.objects.get_or_create(organization=org)
    ai_cfg.automation_mode = "auto"
    ai_cfg.auto_mode_confirmed_at = timezone.now()
    ai_cfg.save()

    monkeypatch.setattr(
        "apps.webhooks.views.generate_reply",
        lambda *_a, **_kw: {"reply": "Reply text", "input_tokens": 5, "output_tokens": 3, "latency_ms": 50, "model": "gemini-2.5-flash", "guarded": False},
    )

    def fail_perm(*_a, **_kw):
        raise MetaAPIError("Missing instagram_manage_messages", status_code=403, error_code=200)

    monkeypatch.setattr("apps.webhooks.views.send_dm_message", fail_perm)
    now_ms = int(timezone.now().timestamp() * 1000)
    raw, sig = _sign_webhook({
        "object": "instagram",
        "entry": [{"id": "178414000088333", "messaging": [{"sender": {"id": "cust_f1"}, "recipient": {"id": "178414000088333"}, "timestamp": now_ms, "message": {"mid": "mid_fail_1", "text": "Help"}}]}],
    })
    resp = client.post("/api/v1/webhooks/instagram/", data=raw, content_type="application/json", HTTP_X_HUB_SIGNATURE_256=sig)
    assert resp.status_code == 200
    assert AutomationLog.objects.filter(organization=org, action="auto_dm_failed", status="failed").exists()
    assert Notification.objects.filter(organization=org, category="system").exists()
    account.refresh_from_db()
    assert account.status == "connected"  # Permission error must NOT mark account expired

    # Verify send_dm_message retries once on transient 500 error and succeeds on 2nd attempt
    from apps.instagram.services import send_dm_message

    attempts = {"n": 0}

    def mock_flaky(method, url, headers=None, params=None, json=None, timeout=None):
        attempts["n"] += 1
        req = httpx.Request(method, url)
        if attempts["n"] == 1:
            return httpx.Response(500, request=req, json={"error": {"message": "Temp error", "code": 2}})
        return httpx.Response(200, request=req, json={"message_id": "mid_retry_ok"})

    monkeypatch.setattr(httpx, "request", mock_flaky)
    res = send_dm_message("SUAT_FAIL_TOK", "178414000088333", "cust_f1", "Hi", max_retries=1)
    assert res["message_id"] == "mid_retry_ok"
    assert attempts["n"] == 2


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    GEMINI_API_KEY="SUPER_SECRET_GEMINI_KEY_VALUE",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_dm_sync_triggers_auto_reply_emits_stage_logs_and_scrubs_secrets(monkeypatch, caplog):
    from datetime import timedelta
    from django.utils import timezone
    from apps.ai.models import AISettings
    from apps.automation.models import AutomationLog, AutomationRule
    from apps.knowledge.models import KnowledgeSource

    client, _, org = _register_user_and_client(email="syncauto@example.com", org_name="Sync Auto Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000099111", token="SUPER_SECRET_META_TOKEN")
    ai_cfg, _ = AISettings.objects.get_or_create(organization=org)
    ai_cfg.automation_mode = "auto"
    ai_cfg.auto_mode_confirmed_at = timezone.now()
    ai_cfg.system_instructions = "Always be concise and mention warranty."
    ai_cfg.save()

    KnowledgeSource.objects.create(
        organization=org,
        title="Warranty FAQ",
        source_type="faq",
        content="All orders include a 2-year warranty.",
        is_active=True,
    )
    AutomationRule.objects.create(
        organization=org,
        name="Warranty AI Rule",
        trigger_type="keyword",
        keyword="warranty",
        match_mode="contains",
        use_ai=True,
        is_active=True,
    )

    now = timezone.now()
    recent_1 = (now - timedelta(minutes=5)).isoformat()
    recent_2 = (now - timedelta(minutes=2)).isoformat()
    old_ts = (now - timedelta(hours=30)).isoformat()

    meta_threads = [
        # Thread 1: two incoming messages -> should reply ONCE to the latest, with msg_1 in history
        {
            "id": "t_auto_1",
            "participants": {"data": [{"id": "178414000099111"}, {"id": "cust_sync_1", "username": "alice_sync"}]},
            "messages": {
                "data": [
                    {
                        "id": "m_sync_1",
                        "message": "Hello, quick question",
                        "from": {"id": "cust_sync_1", "username": "alice_sync"},
                        "created_time": recent_1,
                    },
                    {
                        "id": "m_sync_2",
                        "message": "PRIVATE_CUSTOMER_WARRANTY_TEXT",
                        "from": {"id": "cust_sync_1", "username": "alice_sync"},
                        "created_time": recent_2,
                    },
                ]
            },
        },
        # Thread 2: customer message followed by our outgoing reply -> MUST NOT auto-reply
        {
            "id": "t_answered_2",
            "participants": {"data": [{"id": "178414000099111"}, {"id": "cust_sync_2", "username": "bob_sync"}]},
            "messages": {
                "data": [
                    {
                        "id": "m_sync_2a",
                        "message": "Is this in stock?",
                        "from": {"id": "cust_sync_2", "username": "bob_sync"},
                        "created_time": recent_1,
                    },
                    {
                        "id": "m_sync_2b",
                        "message": "Yes, in stock!",
                        "from": {"id": "178414000099111"},
                        "created_time": recent_2,
                    },
                ]
            },
        },
        # Thread 3: stale message > 24h old -> MUST skip auto-reply
        {
            "id": "t_stale_3",
            "participants": {"data": [{"id": "178414000099111"}, {"id": "cust_sync_3", "username": "carol_sync"}]},
            "messages": {
                "data": [
                    {
                        "id": "m_sync_3a",
                        "message": "Old message from yesterday",
                        "from": {"id": "cust_sync_3", "username": "carol_sync"},
                        "created_time": old_ts,
                    }
                ]
            },
        },
    ]

    ai_seen = {}
    meta_sent = []

    def fake_generate(cfg, msg, snippets, history=None, **_kwargs):
        ai_seen["instructions"] = cfg.system_instructions
        ai_seen["msg"] = msg
        ai_seen["snippets"] = snippets
        ai_seen["history"] = history
        return {
            "reply": "Yes! Every order includes a 2-year warranty.",
            "input_tokens": 30,
            "output_tokens": 12,
            "latency_ms": 110,
            "model": "gemini-2.5-flash",
            "guarded": False,
        }

    def mock_httpx(method, url, headers=None, params=None, json=None, timeout=None):
        req = httpx.Request(method, url)
        if method == "GET" and "/conversations" in url:
            assert "graph.facebook.com/v22.0/178414000099111/conversations" in url
            return httpx.Response(200, request=req, json={"data": meta_threads})
        if method == "POST" and "/messages" in url:
            assert "graph.facebook.com/v22.0/178414000099111/messages" in url
            meta_sent.append(json)
            return httpx.Response(200, request=req, json={"message_id": "mid_sync_ai_out_1"})
        raise AssertionError(f"Unexpected httpx request: {method} {url}")

    monkeypatch.setattr("apps.automation.services.default_generate_reply", fake_generate)
    monkeypatch.setattr(httpx, "request", mock_httpx)

    with caplog.at_level("INFO", logger="apps.automation"):
        resp = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/")

    assert resp.status_code == 200
    assert resp.data["messages_created"] == 5
    assert resp.data["auto_replies_triggered"] == 1

    # Verify full org context passed to Gemini
    assert ai_seen["instructions"] == "Always be concise and mention warranty."
    assert ai_seen["msg"] == "PRIVATE_CUSTOMER_WARRANTY_TEXT"
    assert any("2-year warranty" in s for s in ai_seen["snippets"])
    assert any("Hello, quick question" in h for h in (ai_seen["history"] or []))

    # Verify exactly one outgoing DM sent to cust_sync_1
    assert len(meta_sent) == 1
    assert meta_sent[0]["recipient"]["id"] == "cust_sync_1"
    assert meta_sent[0]["message"]["text"] == "Yes! Every order includes a 2-year warranty."
    assert Message.objects.filter(
        external_message_id="mid_sync_ai_out_1", sender_type="ai", direction="outgoing", delivery_status="delivered"
    ).exists()
    assert AutomationLog.objects.filter(organization=org, action="auto_dm_sent", status="succeeded").exists()

    # Verify required structured stage logs are present and zero secrets/DM text leaked
    for stage in (
        "incoming_message_received",
        "automation_trigger_started",
        "ai_generation_started",
        "ai_generation_succeeded",
        "instagram_reply_sending",
        "instagram_reply_sent",
        "automation_skipped reason=outside_24h_window",
    ):
        assert stage in caplog.text, f"Missing expected structured log stage: {stage}"
    assert "SUPER_SECRET_META_TOKEN" not in caplog.text
    assert "SUPER_SECRET_GEMINI_KEY_VALUE" not in caplog.text
    assert "PRIVATE_CUSTOMER_WARRANTY_TEXT" not in caplog.text

    # Re-running sync MUST NOT trigger any duplicate reply
    caplog.clear()
    with caplog.at_level("INFO", logger="apps.automation"):
        resp2 = client.post(f"/api/v1/instagram/accounts/{account.id}/sync-messages/")
    assert resp2.status_code == 200
    assert resp2.data["messages_created"] == 0
    assert resp2.data["auto_replies_triggered"] == 0
    assert len(meta_sent) == 1


@pytest.mark.django_db
@override_settings(
    DEBUG=True,
    GEMINI_API_KEY="SUPER_SECRET_GEMINI_KEY_VALUE",
    INSTAGRAM_GRAPH_API_VERSION="v22.0",
)
def test_automation_duplicate_draft_skip_and_dashboard_recent_failures(monkeypatch, caplog):
    from django.utils import timezone
    from apps.ai.models import AISettings
    from apps.automation.services import process_incoming_dm_automation

    client, _, org = _register_user_and_client(email="dashfail@example.com", org_name="Dash Fail Org")
    account = _create_connected_ig_account(org, ig_user_id="178414000099222", token="SUAT_DASH_TOK")
    ai_cfg, _ = AISettings.objects.get_or_create(organization=org)
    ai_cfg.automation_mode = "auto"
    ai_cfg.auto_mode_confirmed_at = timezone.now()
    ai_cfg.save()

    conv = Conversation.objects.create(
        organization=org,
        instagram_account=account,
        external_thread_id="178414000099222:cust_d1",
        customer_ig_id="cust_d1",
        customer_username="cust_d1",
    )
    in_msg = Message.objects.create(
        conversation=conv,
        external_message_id="m_in_d1",
        sender_type="customer",
        direction="incoming",
        body="SECRET_FAIL_BODY",
        delivery_status="received",
    )

    # First, create a pending AI draft -> engine must skip with draft_already_exists
    draft = Message.objects.create(
        conversation=conv,
        sender_type="ai",
        direction="outgoing",
        body="Draft reply",
        ai_suggestion_status="pending",
        delivery_status="draft",
    )
    with caplog.at_level("INFO", logger="apps.automation"):
        skipped = process_incoming_dm_automation(
            account=account,
            conv=conv,
            incoming_msg=in_msg,
            sender_id="cust_d1",
            ai_cfg=ai_cfg,
            token="SUAT_DASH_TOK",
            source="dm_sync",
        )
    assert skipped == {"status": "skipped", "reason": "draft_already_exists"}
    assert "automation_skipped reason=draft_already_exists" in caplog.text

    # Remove draft and simulate Gemini failure -> logs automation_failed & surfaces in dashboard overview
    draft.delete()

    def boom(*_a, **_kw):
        raise RuntimeError("Upstream 503 overloaded")

    caplog.clear()
    with caplog.at_level("INFO", logger="apps.automation"):
        failed = process_incoming_dm_automation(
            account=account,
            conv=conv,
            incoming_msg=in_msg,
            sender_id="cust_d1",
            ai_cfg=ai_cfg,
            token="SUAT_DASH_TOK",
            source="webhook",
            generate_reply_fn=boom,
        )
    assert failed == {"status": "failed", "reason": "ai_generation_failed"}
    assert "automation_failed stage=ai_generation" in caplog.text
    assert "SECRET_FAIL_BODY" not in caplog.text
    assert "SUAT_DASH_TOK" not in caplog.text

    overview = client.get("/api/v1/analytics/overview/")
    assert overview.status_code == 200
    failures = overview.data["auto_reply_status"]["recent_failures_detail"]
    assert len(failures) == 1
    assert failures[0]["action"] == "ai_reply_failed"
    assert "RuntimeError" in failures[0]["detail"]
