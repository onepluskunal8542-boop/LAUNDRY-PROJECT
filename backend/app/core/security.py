"""Supabase JWT verification using JWKS (RS256/ES256) with optional HS256 fallback."""
import threading
from typing import Any

import jwt
from jwt import PyJWKClient

from .config import Settings, get_settings
from .errors import ApiError


class TokenVerifier:
    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()
        self._jwks_client: PyJWKClient | None = None
        self._lock = threading.Lock()

    def _get_jwks_client(self) -> PyJWKClient:
        with self._lock:
            if self._jwks_client is None:
                self._jwks_client = PyJWKClient(
                    self._settings.jwks_url,
                    cache_keys=True,
                    cache_jwk_set=True,
                    lifespan=3600,
                    timeout=self._settings.request_timeout_seconds,
                )
            return self._jwks_client

    def verify(self, token: str) -> dict[str, Any]:
        if not self._settings.supabase_url:
            raise ApiError(503, "AUTH_NOT_CONFIGURED", "Authentication service is not configured.")
        try:
            unverified = jwt.get_unverified_header(token)
            algorithm = unverified.get("alg")
            if algorithm in {"HS256", "HS384", "HS512"}:
                if not self._settings.supabase_jwt_secret:
                    raise ApiError(401, "INVALID_TOKEN", "Signing algorithm is not accepted.")
                return jwt.decode(
                    token,
                    self._settings.supabase_jwt_secret,
                    algorithms=["HS256", "HS384", "HS512"],
                    audience=self._settings.supabase_jwt_audience,
                    issuer=self._settings.jwt_issuer,
                    options={"require": ["exp", "sub", "iss", "aud"]},
                )
            if algorithm not in {"RS256", "RS384", "ES256", "ES384"}:
                raise ApiError(401, "INVALID_TOKEN", "Signing algorithm is not accepted.")
            signing_key = self._get_jwks_client().get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256", "RS384", "ES256", "ES384"],
                audience=self._settings.supabase_jwt_audience,
                issuer=self._settings.jwt_issuer,
                options={"require": ["exp", "sub", "iss", "aud"]},
            )
        except ApiError:
            raise
        except (jwt.PyJWTError, ValueError, OSError) as exc:
            raise ApiError(401, "INVALID_TOKEN", "Session is invalid or expired. Please sign in again.") from exc


_verifier: TokenVerifier | None = None


def get_token_verifier() -> TokenVerifier:
    global _verifier
    if _verifier is None:
        _verifier = TokenVerifier()
    return _verifier
