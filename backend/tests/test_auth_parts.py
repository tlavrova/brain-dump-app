from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.auth.emails import login_email
from brain_dump.auth.sessions import create_session, user_for_session
from brain_dump.auth.users import get_or_create_user
from brain_dump.config import Settings
from brain_dump.models import User


def test_login_email_puts_token_in_fragment(settings: Settings) -> None:
    settings.app_url = "https://brain.example.ts.net/"
    mail = login_email(settings, "me@example.com", "tok-123")
    assert mail.to == "me@example.com"
    assert "https://brain.example.ts.net/auth/verify#token=tok-123" in mail.text
    assert "?token=" not in mail.text
    assert f"{settings.login_token_minutes} minutes" in mail.text


async def test_get_or_create_user_normalizes_and_reuses(db: AsyncSession) -> None:
    first = await get_or_create_user(db, " Me@Example.com ")
    second = await get_or_create_user(db, "me@example.com")
    await db.commit()
    assert first.id == second.id
    assert first.email == "me@example.com"
    assert len((await db.scalars(select(User))).all()) == 1


async def test_create_session_is_found_by_its_token(db: AsyncSession, settings: Settings) -> None:
    user = await get_or_create_user(db, "me@example.com")
    new = await create_session(db, settings, user)
    await db.commit()
    found = await user_for_session(db, new.token)
    assert found is not None and found.id == user.id
    assert await user_for_session(db, "not-a-token") is None
