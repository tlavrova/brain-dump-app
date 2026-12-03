"""Users: looked up by email, created on first sign-in."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.models import User


def normalize_email(email: str) -> str:
    return email.strip().lower()


async def get_or_create_user(db: AsyncSession, email: str) -> User:
    """Return the user with this email, creating it if needed. Flushes; the caller commits."""
    email = normalize_email(email)
    user = await db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email)
        db.add(user)
        await db.flush()
    return user
