"""Real PyJWT verification tests (HS256 fallback path used by legacy Supabase projects)."""
import time
import uuid

import jwt
import pytest

from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import TokenVerifier

URL = "https://example.supabase.co"
SECRET = "test-signing-secret-not-used-in-production"
USER_ID = str(uuid.uuid4())


def make_token(**overrides):
    now = int(time.time())
    payload = {
        "sub": USER_ID,
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": now + 300,
        "iat": now,
        **overrides,
    }
    return jwt.encode(payload, SECRET, algorithm="HS256")


def verifier() -> TokenVerifier:
    return TokenVerifier(Settings(supabase_url=URL, supabase_jwt_secret=SECRET))


def test_valid_token_verifies():
    claims = verifier().verify(make_token())
    assert claims["sub"] == USER_ID


def test_expired_token_rejected():
    with pytest.raises(ApiError) as err:
        verifier().verify(make_token(exp=int(time.time()) - 10))
    assert err.value.status_code == 401


def test_wrong_audience_rejected():
    with pytest.raises(ApiError) as err:
        verifier().verify(make_token(aud="service_role"))
    assert err.value.code == "INVALID_TOKEN"


def test_wrong_issuer_rejected():
    with pytest.raises(ApiError) as err:
        verifier().verify(make_token(iss="https://evil.example/auth/v1"))
    assert err.value.code == "INVALID_TOKEN"


def test_tampered_signature_rejected():
    token = make_token()
    tampered = token[:-3] + ("abc" if not token.endswith("abc") else "xyz")
    with pytest.raises(ApiError):
        verifier().verify(tampered)


def test_settings_reject_non_https_supabase_url():
    with pytest.raises(ValueError):
        Settings(supabase_url="http://insecure.example.supabase.co")
