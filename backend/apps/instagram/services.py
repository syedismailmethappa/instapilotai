from urllib.parse import urlencode
import httpx
from django.conf import settings


def is_meta_configured() -> bool:
    return bool(settings.INSTAGRAM_APP_ID and settings.INSTAGRAM_APP_SECRET and settings.INSTAGRAM_REDIRECT_URI)


def build_oauth_url(state: str) -> str:
    params = {
        "client_id": settings.INSTAGRAM_APP_ID,
        "redirect_uri": settings.INSTAGRAM_REDIRECT_URI,
        "scope": settings.INSTAGRAM_OAUTH_SCOPES,
        "response_type": "code",
        "state": state,
    }
    return f"https://www.instagram.com/oauth/authorize?{urlencode(params)}"


def fetch_profile(access_token: str) -> dict:
    version = settings.INSTAGRAM_GRAPH_API_VERSION
    resp = httpx.get(
        f"https://graph.instagram.com/{version}/me",
        params={"fields": "id,username,name,profile_picture_url,account_type,followers_count", "access_token": access_token},
        timeout=15.0,
    )
    resp.raise_for_status()
    return resp.json()


def send_dm_message(access_token: str, recipient_id: str, text: str) -> dict:
    version = settings.INSTAGRAM_GRAPH_API_VERSION
    url = f"https://graph.instagram.com/{version}/me/messages"
    resp = httpx.post(
        url,
        headers={"Authorization": f"Bearer {access_token}"},
        json={"recipient": {"id": recipient_id}, "message": {"text": text}},
        timeout=15.0,
    )
    resp.raise_for_status()
    return resp.json()


def send_public_comment_reply(access_token: str, comment_id: str, text: str) -> dict:
    version = settings.INSTAGRAM_GRAPH_API_VERSION
    url = f"https://graph.instagram.com/{version}/{comment_id}/replies"
    resp = httpx.post(
        url,
        headers={"Authorization": f"Bearer {access_token}"},
        json={"message": text},
        timeout=15.0,
    )
    resp.raise_for_status()
    return resp.json()


def send_private_comment_reply(access_token: str, comment_id: str, text: str) -> dict:
    version = settings.INSTAGRAM_GRAPH_API_VERSION
    url = f"https://graph.instagram.com/{version}/me/messages"
    resp = httpx.post(
        url,
        headers={"Authorization": f"Bearer {access_token}"},
        json={"recipient": {"comment_id": comment_id}, "message": {"text": text}},
        timeout=15.0,
    )
    resp.raise_for_status()
    return resp.json()
