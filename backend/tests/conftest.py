"""Test setup.

Tests run on TEST_DATABASE_URL when it is set (CI sets a Postgres URL), and on a
throwaway SQLite file otherwise. The schema is created by running the real migrations.
"""

import os
import re
from collections.abc import AsyncIterator, Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.api.app import create_app
from brain_dump.auth.users import get_or_create_user
from brain_dump.config import Settings, get_settings
from brain_dump.db import Base, make_engine, make_sessionmaker
from brain_dump.mailer import Mail
from brain_dump.models import User

BACKEND = Path(__file__).resolve().parents[1]
ALLOWED = "me@example.com"


class FakeMailer:
    def __init__(self) -> None:
        self.sent: list[Mail] = []

    async def send(self, mail: Mail) -> None:
        self.sent.append(mail)

    def last_token(self) -> str:
        match = re.search(r"#token=([\w-]+)", self.sent[-1].text)
        assert match, self.sent[-1].text
        return match.group(1)


@pytest.fixture(scope="session")
def database_url(tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    url = os.environ.get("TEST_DATABASE_URL") or (
        f"sqlite+aiosqlite:///{tmp_path_factory.mktemp('db') / 'test.db'}"
    )
    old = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url
    get_settings.cache_clear()
    cfg = Config(str(BACKEND / "alembic.ini"))
    command.upgrade(cfg, "head")
    yield url
    command.downgrade(cfg, "base")
    if old is None:
        os.environ.pop("DATABASE_URL", None)
    else:
        os.environ["DATABASE_URL"] = old
    get_settings.cache_clear()


@pytest.fixture
def settings(database_url: str) -> Settings:
    return Settings(
        env="dev",
        database_url=database_url,
        app_url="http://test",
        allowed_emails=f"{ALLOWED}, Second@Example.com",
        cookie_secure=False,
        email_backend="console",
    )


@pytest.fixture
def mailer() -> FakeMailer:
    return FakeMailer()


@pytest.fixture
async def db(settings: Settings) -> AsyncIterator[AsyncSession]:
    engine = make_engine(settings.database_url)
    async with make_sessionmaker(engine)() as session:
        yield session
    async with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            await conn.execute(text(f"DELETE FROM {table.name}"))  # noqa: S608
    await engine.dispose()


@pytest.fixture
async def client(
    settings: Settings, mailer: FakeMailer, db: AsyncSession
) -> AsyncIterator[AsyncClient]:
    app = create_app(settings, mailer)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
            headers={"X-Requested-With": "brain-dump"},
        ) as c,
    ):
        yield c


async def sign_in(client: AsyncClient, mailer: FakeMailer, email: str = ALLOWED) -> None:
    r = await client.post("/api/auth/login", json={"email": email})
    assert r.status_code == 202
    r = await client.post("/api/auth/verify", json={"token": mailer.last_token()})
    assert r.status_code == 200, r.text


async def switch_user(client: AsyncClient, mailer: FakeMailer, email: str = ALLOWED) -> None:
    """Sign the client out locally and in as someone else."""
    client.cookies.clear()
    await sign_in(client, mailer, email=email)


@pytest.fixture
async def signed_in(client: AsyncClient, mailer: FakeMailer) -> AsyncClient:
    """A client already signed in as ALLOWED."""
    await sign_in(client, mailer)
    return client


async def post_capture(client: AsyncClient, text: str) -> dict:
    """Capture through the API; returns the item as JSON."""
    r = await client.post("/api/captures", json={"text": text})
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
async def user(db: AsyncSession) -> User:
    """The ALLOWED user, for tests that call the domain functions without the API."""
    return await get_or_create_user(db, ALLOWED)
