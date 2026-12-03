import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.models import Capture, Item
from tests.conftest import FakeMailer, sign_in

OTHER = "second@example.com"


async def capture(client: AsyncClient, text: str) -> dict:
    r = await client.post("/api/captures", json={"text": text})
    assert r.status_code == 201, r.text
    return r.json()


async def test_capture_needs_sign_in(client: AsyncClient) -> None:
    assert (await client.post("/api/captures", json={"text": "hi"})).status_code == 401
    assert (await client.get("/api/items")).status_code == 401


async def test_capture_keeps_text_and_makes_an_item(
    client: AsyncClient, mailer: FakeMailer, db: AsyncSession
) -> None:
    await sign_in(client, mailer)
    item = await capture(client, "  buy oat milk\nand bread  ")
    assert item["text"] == "buy oat milk\nand bread"
    assert item["status"] == "open" and item["kind"] == "note"
    cap = await db.scalar(select(Capture))
    assert cap is not None and cap.text == "buy oat milk\nand bread" and cap.status == "new"
    assert (await db.scalar(select(Item))).capture_id == cap.id  # type: ignore[union-attr]


@pytest.mark.parametrize("text", ["", "   \n  "])
async def test_empty_capture_is_refused(client: AsyncClient, mailer: FakeMailer, text: str) -> None:
    await sign_in(client, mailer)
    assert (await client.post("/api/captures", json={"text": text})).status_code == 422


async def test_too_long_capture_is_refused(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer)
    r = await client.post("/api/captures", json={"text": "x" * 10_001})
    assert r.status_code == 422


async def test_list_is_newest_first_and_pages(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer)
    for n in range(5):
        await capture(client, f"thought {n}")
    page1 = (await client.get("/api/items", params={"limit": 3})).json()
    assert [i["text"] for i in page1] == ["thought 4", "thought 3", "thought 2"]
    page2 = (
        await client.get("/api/items", params={"limit": 3, "before": page1[-1]["created_at"]})
    ).json()
    assert [i["text"] for i in page2] == ["thought 1", "thought 0"]


async def test_edit_text(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer)
    item = await capture(client, "call mum")
    r = await client.patch(f"/api/items/{item['id']}", json={"text": "call mum on Sunday"})
    assert r.status_code == 200
    assert r.json()["text"] == "call mum on Sunday"
    blank = await client.patch(f"/api/items/{item['id']}", json={"text": "  "})
    assert blank.status_code == 422


async def test_mark_done_and_open_again(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer)
    item = await capture(client, "water plants")
    done = (await client.patch(f"/api/items/{item['id']}", json={"status": "done"})).json()
    assert done["status"] == "done" and done["done_at"] is not None
    assert (await client.get("/api/items")).json() == []
    assert [i["id"] for i in (await client.get("/api/items?status=done")).json()] == [item["id"]]
    reopened = (await client.patch(f"/api/items/{item['id']}", json={"status": "open"})).json()
    assert reopened["status"] == "open" and reopened["done_at"] is None


async def test_delete(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer)
    item = await capture(client, "temporary")
    assert (await client.delete(f"/api/items/{item['id']}")).status_code == 204
    assert (await client.get("/api/items")).json() == []
    assert (await client.delete(f"/api/items/{item['id']}")).status_code == 404


async def test_users_never_see_or_change_each_others_items(
    client: AsyncClient, mailer: FakeMailer
) -> None:
    await sign_in(client, mailer)
    mine = await capture(client, "my secret thought")

    client.cookies.clear()
    await sign_in(client, mailer, email=OTHER)
    assert (await client.get("/api/items")).json() == []
    assert (await client.get("/api/items?status=done")).json() == []
    url = f"/api/items/{mine['id']}"
    # 404, not 403: another user's item looks exactly like one that does not exist.
    assert (await client.patch(url, json={"text": "hacked"})).status_code == 404
    assert (await client.patch(url, json={"status": "done"})).status_code == 404
    assert (await client.delete(url)).status_code == 404

    client.cookies.clear()
    await sign_in(client, mailer)
    [still] = (await client.get("/api/items")).json()
    assert still["text"] == "my secret thought" and still["status"] == "open"


async def test_unknown_status_is_refused(client: AsyncClient, mailer: FakeMailer) -> None:
    await sign_in(client, mailer)
    assert (await client.get("/api/items?status=deleted")).status_code == 422
