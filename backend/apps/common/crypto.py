import base64
import binascii
import hashlib
import hmac
import secrets
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


class EncryptionConfigurationError(RuntimeError):
    """Raised when FIELD_ENCRYPTION_KEY is missing or encryption cannot be performed."""


class TokenDecryptionError(RuntimeError):
    """Raised when a stored encrypted secret cannot be decrypted with the current key."""


def _get_fernet() -> Fernet:
    raw = (settings.FIELD_ENCRYPTION_KEY or "").strip()
    if raw:
        try:
            # Accept a valid 32-byte urlsafe base64 Fernet key directly.
            return Fernet(raw.encode("utf-8"))
        except Exception:
            digest = hashlib.sha256(raw.encode("utf-8")).digest()
            return Fernet(base64.urlsafe_b64encode(digest))
    # Derive strictly from SECRET_KEY only for local dev when FIELD_ENCRYPTION_KEY is unset.
    if not settings.DEBUG:
        raise EncryptionConfigurationError("FIELD_ENCRYPTION_KEY must be configured in production.")
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    try:
        return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")
    except EncryptionConfigurationError:
        raise
    except Exception as exc:
        raise EncryptionConfigurationError(f"Failed to encrypt secret: {type(exc).__name__}") from exc


def decrypt_secret(ciphertext: str) -> str:
    if not ciphertext:
        return ""
    if not isinstance(ciphertext, str):
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except EncryptionConfigurationError:
        raise
    except (InvalidToken, ValueError, TypeError, UnicodeDecodeError, binascii.Error):
        return ""


def verify_meta_signature(raw_body: bytes, signature_header: str, app_secret: str) -> bool:
    if not raw_body or not signature_header or not app_secret:
        return False
    if not signature_header.startswith("sha256="):
        return False
    expected = "sha256=" + hmac.new(
        app_secret.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature_header.strip())


def generate_opaque_token(length: int = 32) -> str:
    return secrets.token_urlsafe(length)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()
