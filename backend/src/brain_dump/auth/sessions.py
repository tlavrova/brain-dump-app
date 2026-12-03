"""Sessions: a signed-in browser. The cookie holds the token; only its SHA-256 is stored.

Any sign-in method (email link today, passkeys later) ends in create_session.
"""

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.config import Settings
from brain_dump.db import utcnow
from brain_dump.models import Session, User
from brain_dump.security import hash_token, new_token


@dataclass(frozen=True)
class NewSession:
    token: str
    user: User


async def create_session(db: AsyncSession, settings: Settings, user: User) -> NewSession:
    """Add a session for the user. Flushes nothing; the caller commits."""
    token = new_token()
    db.add(
        Session(
            user_id=user.id,
            token_hash=hash_token(token),
            expires_at=utcnow() + timedelta(days=settings.session_days),
        )
    )
    return NewSession(token=token, user=user)


async def user_for_session(db: AsyncSession, token: str) -> User | None:
    return await db.scalar(
        select(User)
        .join(Session, Session.user_id == User.id)
        .where(Session.token_hash == hash_token(token), Session.expires_at > utcnow())
    )


async def end_session(db: AsyncSession, token: str) -> None:
    await db.execute(delete(Session).where(Session.token_hash == hash_token(token)))
    await db.commit()
