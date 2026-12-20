import time
from dataclasses import replace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException

from app.services import auth

POOL = "ap-south-1_TestPool"
CLIENT = "testclient123"
ISS = f"https://cognito-idp.ap-south-1.amazonaws.com/{POOL}"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


class _Key:
    key = KEY.public_key()


class _Jwks:
    def get_signing_key_from_jwt(self, _token):
        return _Key()


@pytest.fixture(autouse=True)
def cognito(monkeypatch):
    monkeypatch.setattr(auth, "settings", replace(auth.settings, cognito_user_pool_id=POOL, cognito_client_id=CLIENT))
    monkeypatch.setattr(auth, "_jwks_client", lambda: _Jwks())


def token(**over):
    claims = {"sub": "user-1", "aud": CLIENT, "iss": ISS, "token_use": "id", "email": "a@b.c",
              "exp": int(time.time()) + 600, **over}
    return jwt.encode(claims, KEY, algorithm="RS256")


def test_valid_token_identifies_user():
    u = auth.resolve_user(f"Bearer {token()}", None)
    assert u == {"user_id": "cognito:user-1", "email": "a@b.c", "signed_in": True}


@pytest.mark.parametrize("over", [{"exp": int(time.time()) - 10}, {"aud": "other"}, {"iss": "https://evil"}, {"token_use": "access"}])
def test_bad_tokens_rejected(over):
    with pytest.raises(HTTPException) as e:
        auth.resolve_user(f"Bearer {token(**over)}", "anon-1")
    assert e.value.status_code == 401


def test_anonymous_fallback():
    assert auth.resolve_user(None, "anon-1")["user_id"] == "anon-1"
    with pytest.raises(HTTPException):
        auth.resolve_user(None, None)
