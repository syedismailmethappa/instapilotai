import base64
import logging
import httpx
from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend

logger = logging.getLogger(__name__)

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"


def is_gmail_api_configured() -> bool:
    return bool(
        getattr(settings, "GOOGLE_GMAIL_CLIENT_ID", "")
        and getattr(settings, "GOOGLE_GMAIL_CLIENT_SECRET", "")
        and getattr(settings, "GOOGLE_GMAIL_REFRESH_TOKEN", "")
    )


def _fetch_access_token(client: httpx.Client) -> str:
    resp = client.post(
        GOOGLE_TOKEN_URL,
        data={
            "client_id": settings.GOOGLE_GMAIL_CLIENT_ID,
            "client_secret": settings.GOOGLE_GMAIL_CLIENT_SECRET,
            "refresh_token": settings.GOOGLE_GMAIL_REFRESH_TOKEN,
            "grant_type": "refresh_token",
        },
        timeout=15.0,
    )
    resp.raise_for_status()
    token = resp.json().get("access_token")
    if not token:
        raise RuntimeError("Google OAuth token response did not include access_token.")
    return token


class GmailAPIEmailBackend(BaseEmailBackend):
    """Django email backend delivering mail via Google Cloud Console Gmail API (no SMTP)."""

    def send_messages(self, email_messages):
        if not email_messages:
            return 0
        if not is_gmail_api_configured():
            if self.fail_silently:
                return 0
            raise RuntimeError(
                "Google Gmail API credentials are not configured. "
                "Set GOOGLE_GMAIL_CLIENT_ID, GOOGLE_GMAIL_CLIENT_SECRET, and GOOGLE_GMAIL_REFRESH_TOKEN."
            )

        sent_count = 0
        with httpx.Client() as client:
            try:
                access_token = _fetch_access_token(client)
            except Exception as exc:
                logger.error("Failed to fetch Google OAuth access token for Gmail API: %s", exc)
                if self.fail_silently:
                    return 0
                raise

            headers = {"Authorization": f"Bearer {access_token}"}
            for message in email_messages:
                try:
                    raw_mime = message.message().as_bytes()
                    encoded = base64.urlsafe_b64encode(raw_mime).decode("ascii").rstrip("=")
                    resp = client.post(
                        GMAIL_SEND_URL,
                        headers=headers,
                        json={"raw": encoded},
                        timeout=15.0,
                    )
                    resp.raise_for_status()
                    sent_count += 1
                except Exception as exc:
                    logger.error("Gmail API send failed: %s", exc)
                    if not self.fail_silently:
                        raise
        return sent_count
