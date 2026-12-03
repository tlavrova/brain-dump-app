from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from brain_dump.api.app import create_app
from brain_dump.config import Settings
from tests.conftest import FakeMailer


async def test_health(client: AsyncClient) -> None:
    r = await client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


async def test_security_headers(client: AsyncClient) -> None:
    r = await client.get("/api/health")
    assert "default-src 'self'" in r.headers["content-security-policy"]
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"


async def test_api_writes_need_csrf_header(client: AsyncClient, mailer: FakeMailer) -> None:
    r = await client.post(
        "/api/auth/login",
        json={"email": "me@example.com"},
        headers={"X-Requested-With": ""},
    )
    assert r.status_code == 403
    assert mailer.sent == []


def test_prod_refuses_unsafe_settings() -> None:
    with pytest.raises(ValidationError):
        Settings(env="prod", email_backend="console")
    with pytest.raises(ValidationError):
        Settings(env="prod", cookie_secure=False)


async def test_serves_frontend_with_spa_fallback(settings: Settings, tmp_path: Path) -> None:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><title>app</title>")
    (dist / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path / "secret.txt").write_text("nope")
    settings.static_dir = dist
    app = create_app(settings, FakeMailer())
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c,
    ):
        assert "<title>app</title>" in (await c.get("/")).text
        assert "<title>app</title>" in (await c.get("/tasks/today")).text
        assert (await c.get("/assets/app.js")).text == "console.log(1)"
        assert (await c.get("/api/nope")).status_code == 404
        assert "nope" not in (await c.get("/..%2Fsecret.txt")).text
