"""Sign-in by email link, and sessions. No HTTP here: the API and tests call these."""

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.config import Settings
from brain_dump.db import utcnow
from brain_dump.mailer import Mail, Mailer
from brain_dump.models import LoginToken, Session, User
from brain_dump.security import hash_token, new_token


def normalize_email(email: str) -> str:
    return email.strip().lower()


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
    # The token is in the fragment, so it never reaches server logs or Referer headers.
    link = f"{settings.app_url.rstrip('/')}/auth/verify#token={token}"
    await mailer.send(
        Mail(
            to=email,
            subject="Sign in to Brain Dump",
            text=(
                f"Open this link to sign in:\n\n{link}\n\n"
                f"It works once and expires in {settings.login_token_minutes} minutes. "
                "If you did not ask for it, ignore this email."
            ),
        )
    )


@dataclass(frozen=True)
class NewSession:
    token: str
    user: User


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
    user = await db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email)
        db.add(user)
        await db.flush()
    session_token = new_token()
    db.add(
        Session(
            user_id=user.id,
            token_hash=hash_token(session_token),
            expires_at=now + timedelta(days=settings.session_days),
        )
    )
    await db.commit()
    return NewSession(token=session_token, user=user)


async def user_for_session(db: AsyncSession, token: str) -> User | None:
    return await db.scalar(
        select(User)
        .join(Session, Session.user_id == User.id)
        .where(Session.token_hash == hash_token(token), Session.expires_at > utcnow())
    )


async def end_session(db: AsyncSession, token: str) -> None:
    await db.execute(delete(Session).where(Session.token_hash == hash_token(token)))
    await db.commit()
