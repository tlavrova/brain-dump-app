from datetime import timedelta

from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.db import utcnow
from brain_dump.models import LoginToken, Session, User
from brain_dump.security import hash_token
from tests.conftest import ALLOWED, FakeMailer, sign_in


async def test_sign_in_flow(client: AsyncClient, mailer: FakeMailer) -> None:
    assert (await client.get("/api/me")).status_code == 401

    await sign_in(client, mailer)

    r = await client.get("/api/me")
    assert r.status_code == 200
    assert r.json()["email"] == ALLOWED


async def test_link_points_to_app_with_token_in_fragment(
    client: AsyncClient, mailer: FakeMailer
) -> None:
    await client.post("/api/auth/login", json={"email": ALLOWED})
    assert mailer.sent[-1].to == ALLOWED
    assert "http://test/auth/verify#token=" in mailer.sent[-1].text


async def test_unknown_email_gets_same_answer_and_no_mail(
    client: AsyncClient, mailer: FakeMailer
) -> None:
    r = await client.post("/api/auth/login", json={"email": "stranger@example.com"})
    assert r.status_code == 202
    assert r.json() == {"ok": True}
    assert mailer.sent == []


async def test_email_is_case_and_space_insensitive(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer, email="  SECOND@example.COM ")
    assert (await client.get("/api/me")).json()["email"] == "second@example.com"


async def test_token_works_only_once(client: AsyncClient, mailer: FakeMailer) -> None:
    await client.post("/api/auth/login", json={"email": ALLOWED})
    token = mailer.last_token()
    assert (await client.post("/api/auth/verify", json={"token": token})).status_code == 200
    assert (await client.post("/api/auth/verify", json={"token": token})).status_code == 401


async def test_expired_token_is_refused(
    client: AsyncClient, mailer: FakeMailer, db: AsyncSession
) -> None:
    await client.post("/api/auth/login", json={"email": ALLOWED})
    token = mailer.last_token()
    await db.execute(
        update(LoginToken)
        .where(LoginToken.token_hash == hash_token(token))
        .values(expires_at=utcnow() - timedelta(seconds=1))
    )
    await db.commit()
    assert (await client.post("/api/auth/verify", json={"token": token})).status_code == 401


async def test_unknown_token_is_refused(client: AsyncClient) -> None:
    r = await client.post("/api/auth/verify", json={"token": "nope"})
    assert r.status_code == 401


async def test_removed_from_allowlist_cannot_finish_sign_in(
    client: AsyncClient, mailer: FakeMailer
) -> None:
    await client.post("/api/auth/login", json={"email": ALLOWED})
    token = mailer.last_token()
    client._transport.app.state.settings.allowed_emails = "someone-else@example.com"  # type: ignore[attr-defined]
    assert (await client.post("/api/auth/verify", json={"token": token})).status_code == 401


async def test_login_requests_are_rate_limited(client: AsyncClient, mailer: FakeMailer) -> None:
    for _ in range(7):
        assert (await client.post("/api/auth/login", json={"email": ALLOWED})).status_code == 202
    assert len(mailer.sent) == 5


async def test_tokens_and_sessions_are_stored_hashed(
    client: AsyncClient, mailer: FakeMailer, db: AsyncSession
) -> None:
    await client.post("/api/auth/login", json={"email": ALLOWED})
    token = mailer.last_token()
    await client.post("/api/auth/verify", json={"token": token})
    cookie = client.cookies["bd_session"]
    stored = (await db.scalars(select(LoginToken.token_hash))).all()
    assert token not in stored and hash_token(token) in stored
    assert (await db.scalar(select(Session.token_hash))) == hash_token(cookie)


async def test_session_cookie_flags(client: AsyncClient, mailer: FakeMailer) -> None:
    await client.post("/api/auth/login", json={"email": ALLOWED})
    r = await client.post("/api/auth/verify", json={"token": mailer.last_token()})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/" in cookie


async def test_expired_session_is_refused(
    client: AsyncClient, mailer: FakeMailer, db: AsyncSession
) -> None:
    await sign_in(client, mailer)
    await db.execute(update(Session).values(expires_at=utcnow() - timedelta(seconds=1)))
    await db.commit()
    assert (await client.get("/api/me")).status_code == 401


async def test_logout_ends_the_session(
    client: AsyncClient, mailer: FakeMailer, db: AsyncSession
) -> None:
    await sign_in(client, mailer)
    old_cookie = client.cookies["bd_session"]
    assert (await client.post("/api/auth/logout")).status_code == 204
    assert (await client.get("/api/me")).status_code == 401
    # The old cookie is dead on the server too, not just removed from the browser.
    client.cookies.set("bd_session", old_cookie)
    assert (await client.get("/api/me")).status_code == 401
    assert (await db.scalar(select(Session))) is None


async def test_second_sign_in_reuses_the_user(
    client: AsyncClient, mailer: FakeMailer, db: AsyncSession
) -> None:
    await sign_in(client, mailer)
    await sign_in(client, mailer)
    assert len((await db.scalars(select(User))).all()) == 1
