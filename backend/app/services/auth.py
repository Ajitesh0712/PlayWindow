"""Who is calling: a signed-in Amazon Cognito user, or an anonymous browser.

* If Cognito is configured and the request carries ``Authorization: Bearer <ID token>``,
  the token is verified against the user pool's public keys (signature, issuer,
  audience, expiry, token_use) and the user id becomes ``cognito:<sub>``.
* Otherwise the anonymous per-browser id from the ``X-User-Id`` header is used, so
  people can still save plans without an account.

An invalid or expired token is rejected with 401 instead of silently falling back,
so a signed-in user never writes plans into an anonymous bucket by accident.
"""
from __future__ import annotations

from functools import lru_cache
from typing import Any

from fastapi import HTTPException

from ..config import settings


def cognito_enabled() -> bool:
    return bool(settings.cognito_user_pool_id and settings.cognito_client_id)


def _issuer() -> str:
    pool = settings.cognito_user_pool_id or ""
    region = pool.split("_", 1)[0] or settings.aws_region
    return f"https://cognito-idp.{region}.amazonaws.com/{pool}"


@lru_cache(maxsize=1)
def _jwks_client():
    import jwt

    return jwt.PyJWKClient(f"{_issuer()}/.well-known/jwks.json", cache_keys=True)


def verify_id_token(token: str) -> dict[str, Any]:
    import jwt

    try:
        key = _jwks_client().get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=settings.cognito_client_id,
            issuer=_issuer(),
            options={"require": ["exp", "iss", "sub", "aud"]},
        )
    except Exception as exc:  # signature, expiry, audience, network for JWKS…
        raise HTTPException(401, "Your sign-in has expired. Please sign in again.") from exc
    if claims.get("token_use") != "id":
        raise HTTPException(401, "Expected a Cognito ID token.")
    return claims


def resolve_user(authorization: str | None, x_user_id: str | None) -> dict[str, Any]:
    if authorization and authorization.lower().startswith("bearer ") and cognito_enabled():
        claims = verify_id_token(authorization.split(" ", 1)[1].strip())
        return {"user_id": f"cognito:{claims['sub']}", "email": claims.get("email"), "signed_in": True}
    if not x_user_id or len(x_user_id) > 64:
        raise HTTPException(400, "Missing X-User-Id header")
    return {"user_id": x_user_id, "email": None, "signed_in": False}
