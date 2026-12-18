from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select

from app.auth import CurrentUser, create_token, verify_password
from app.db import SessionDep
from app.models import Calendar, User
from app.permissions import can_edit_calendar
from app.schemas import CalendarOut, MeOut, MeUpdate, Token

router = APIRouter()


@router.post("/auth/login", response_model=Token, tags=["auth"])
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep) -> Token:
    """Form fields `username` (your email) and `password`.

    Form-encoded rather than JSON so the Authorize button on /docs works.
    """
    email = form.username.strip().lower()
    user = session.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not verify_password(user.password_hash, form.password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")
    return Token(access_token=create_token(user.id))


@router.get("/me", response_model=MeOut, tags=["auth"])
def me(user: CurrentUser) -> User:
    return user


@router.patch("/me", response_model=MeOut, tags=["auth"])
def update_me(data: MeUpdate, user: CurrentUser, session: SessionDep) -> User:
    """Change your own preferences. There's no way to change anyone else's."""
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(user, field, value)
    session.commit()
    session.refresh(user)
    return user


@router.get("/calendars", response_model=list[CalendarOut], tags=["calendars"])
def calendars(user: CurrentUser, session: SessionDep) -> list[CalendarOut]:
    cals = session.scalars(select(Calendar).order_by(Calendar.id)).all()
    return [
        CalendarOut(
            id=c.id,
            name=c.name,
            owner_user_id=c.owner_user_id,
            editable=can_edit_calendar(session, user, c.id),
        )
        for c in cals
    ]
