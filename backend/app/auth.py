"""Passwords (argon2) and login tokens (JWT, long-lived).

Tokens are a signed {"sub": user_id, "exp": ...}. No refresh tokens and no
revocation list: two users, ~90-day tokens. To log everyone out, rotate
JWT_SECRET.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from app import config
from app.db import SessionDep
from app.models import User

_hasher = PasswordHasher()
_ALGORITHM = "HS256"

# tokenUrl makes the "Authorize" button on /docs log in with email + password.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def _secret() -> str:
    if not config.JWT_SECRET:
        raise RuntimeError("JWT_SECRET is not set (see .env.example)")
    return config.JWT_SECRET


def create_token(user_id: int) -> str:
    exp = datetime.now(UTC) + timedelta(days=config.JWT_TTL_DAYS)
    return jwt.encode({"sub": str(user_id), "exp": exp}, _secret(), algorithm=_ALGORITHM)


def current_user(token: Annotated[str, Depends(oauth2_scheme)], session: SessionDep) -> User:
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Not logged in, or the login has expired",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, _secret(), algorithms=[_ALGORITHM])
        user = session.get(User, int(payload["sub"]))
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise unauthorized from None
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(current_user)]
