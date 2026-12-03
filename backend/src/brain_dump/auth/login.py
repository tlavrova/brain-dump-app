"""Sign-in by one-time email link. No HTTP here: the API and tests call these."""

from datetime import timedelta

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.auth.emails import login_email
from brain_dump.auth.sessions import NewSession, create_session
from brain_dump.auth.users import get_or_create_user, normalize_email
from brain_dump.config import Settings
from brain_dump.db import utcnow
from brain_dump.mailer import Mailer
from brain_dump.models import LoginToken
from brain_dump.security import hash_token, new_token


async def request_login(db: AsyncSession, settings: Settings, mailer: Mailer, email: str) -> None:
    """Email a sign-in link if the address is allowed.

    Says nothing either way, so the API cannot be used to find out who is allowed.
    """
    email = normalize_email(email)
    if email not in settings.allowed_email_set:
        return
    now = utcnow()
    window = timedelta(minutes=settings.login_token_minutes)
    recent = await db.scalar(
        select(func.count())
        .select_from(LoginToken)
        .where(LoginToken.email == email, LoginToken.created_at > now - window)
    )
    if (recent or 0) >= settings.login_requests_per_window:
        return
    token = new_token()
    db.add(LoginToken(email=email, token_hash=hash_token(token), expires_at=now + window))
    await db.commit()
    await mailer.send(login_email(settings, email, token))


async def verify_login(db: AsyncSession, settings: Settings, token: str) -> NewSession | None:
    """Use a sign-in token once. Returns a new session, or None if the token is no good."""
    now = utcnow()
    # One UPDATE marks the token used, so two requests with the same token cannot both win.
    email = await db.scalar(
        update(LoginToken)
        .where(
            LoginToken.token_hash == hash_token(token),
            LoginToken.used_at.is_(None),
            LoginToken.expires_at > now,
        )
        .values(used_at=now)
        .returning(LoginToken.email)
    )
    if email is None or email not in settings.allowed_email_set:
        await db.rollback()
        return None
    user = await get_or_create_user(db, email)
    new = await create_session(db, settings, user)
    await db.commit()
    return new
