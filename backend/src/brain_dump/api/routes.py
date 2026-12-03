"""HTTP routes for health, sign-in and the current user."""

import uuid

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import text

from brain_dump.api.deps import (
    SESSION_COOKIE,
    CurrentUser,
    DbDep,
    MailerDep,
    SessionCookie,
    SettingsDep,
)
from brain_dump.auth import login, sessions

router = APIRouter(prefix="/api")


class LoginRequest(BaseModel):
    email: EmailStr


class VerifyRequest(BaseModel):
    token: str


class Me(BaseModel):
    id: uuid.UUID
    email: str
    timezone: str


@router.get("/health")
async def health(db: DbDep) -> dict[str, str]:
    await db.execute(text("select 1"))
    return {"status": "ok"}


@router.post("/auth/login", status_code=status.HTTP_202_ACCEPTED)
async def request_link(
    body: LoginRequest, db: DbDep, settings: SettingsDep, mailer: MailerDep
) -> dict:
    await login.request_login(db, settings, mailer, str(body.email))
    # Same answer whether or not the address is allowed.
    return {"ok": True}


@router.post("/auth/verify")
async def verify(body: VerifyRequest, response: Response, db: DbDep, settings: SettingsDep) -> Me:
    new = await login.verify_login(db, settings, body.token)
    if new is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This link is invalid or expired")
    response.set_cookie(
        SESSION_COOKIE,
        new.token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path="/",
    )
    return Me(id=new.user.id, email=new.user.email, timezone=new.user.timezone)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response, db: DbDep, token: SessionCookie = None) -> None:
    if token:
        await sessions.end_session(db, token)
    response.delete_cookie(SESSION_COOKIE, path="/")


@router.get("/me")
async def me(user: CurrentUser) -> Me:
    return Me(id=user.id, email=user.email, timezone=user.timezone)
