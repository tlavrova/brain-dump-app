import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.models import Capture, Item
from tests.conftest import FakeMailer, capture, switch_user

OTHER = "second@example.com"


async def count(db: AsyncSession, model: type) -> int:
    return await db.scalar(select(func.count()).select_from(model)) or 0


async def texts(client: AsyncClient, **params: object) -> list[str]:
    r = await client.get("/api/items", params=params)
    assert r.status_code == 200, r.text
    return [i["text"] for i in r.json()]


async def test_needs_sign_in(client: AsyncClient) -> None:
    assert (await client.post("/api/captures", json={"text": "hi"})).status_code == 401
    assert (await client.get("/api/items")).status_code == 401


# Capturing


async def test_capture_keeps_text_and_makes_an_item(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    item = await capture(signed_in, "  buy oat milk\nand bread  ")
    assert item["text"] == "buy oat milk\nand bread"
    assert item["status"] == "open" and item["kind"] == "note"
    cap = await db.scalar(select(Capture))
    stored = await db.scalar(select(Item))
    assert cap is not None and stored is not None
    assert cap.text == "buy oat milk\nand bread" and cap.status == "new"
    assert stored.capture_id == cap.id


@pytest.mark.parametrize("text", ["", "   \n  ", "x" * 10_001])
async def test_capture_refuses_empty_or_too_long(signed_in: AsyncClient, text: str) -> None:
    assert (await signed_in.post("/api/captures", json={"text": text})).status_code == 422


# Listing and paging


async def test_list_is_newest_first_and_pages(signed_in: AsyncClient) -> None:
    for n in range(5):
        await capture(signed_in, f"thought {n}")
    page1 = (await signed_in.get("/api/items", params={"limit": 3})).json()
    assert [i["text"] for i in page1] == ["thought 4", "thought 3", "thought 2"]
    last = page1[-1]
    assert await texts(signed_in, limit=3, before=last["created_at"], before_id=last["id"]) == [
        "thought 1",
        "thought 0",
    ]


async def test_paging_never_skips_items_saved_at_the_same_moment(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    for n in range(3):
        await capture(signed_in, f"same moment {n}")
    await db.execute(update(Item).values(created_at=datetime(2026, 12, 3, 10, 0, tzinfo=UTC)))
    await db.commit()

    seen: list[str] = []
    params: dict[str, object] = {"limit": 1}
    for _ in range(4):
        page = (await signed_in.get("/api/items", params=params)).json()
        if not page:
            break
        seen += [i["text"] for i in page]
        params = {"limit": 1, "before": page[-1]["created_at"], "before_id": page[-1]["id"]}
    assert sorted(seen) == ["same moment 0", "same moment 1", "same moment 2"]


async def test_done_list_is_most_recently_done_first_and_pages(signed_in: AsyncClient) -> None:
    ids = {}
    for name in ["captured first", "captured second", "captured third"]:
        ids[name] = (await capture(signed_in, name))["id"]
    # Done in a different order than captured.
    for name in ["captured second", "captured third", "captured first"]:
        await signed_in.patch(f"/api/items/{ids[name]}", json={"status": "done"})

    page1 = (await signed_in.get("/api/items", params={"status": "done", "limit": 2})).json()
    assert [i["text"] for i in page1] == ["captured first", "captured third"]
    last = page1[-1]
    rest = await texts(
        signed_in, status="done", limit=2, before=last["done_at"], before_id=last["id"]
    )
    assert rest == ["captured second"]


async def test_done_list_never_skips_items_done_at_the_same_moment(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    for n in range(3):
        item = await capture(signed_in, f"done together {n}")
        await signed_in.patch(f"/api/items/{item['id']}", json={"status": "done"})
    await db.execute(update(Item).values(done_at=datetime(2026, 12, 3, 10, 0, tzinfo=UTC)))
    await db.commit()

    seen: list[str] = []
    params: dict[str, object] = {"status": "done", "limit": 1}
    for _ in range(4):
        page = (await signed_in.get("/api/items", params=params)).json()
        if not page:
            break
        seen += [i["text"] for i in page]
        params = {**params, "before": page[-1]["done_at"], "before_id": page[-1]["id"]}
    assert sorted(seen) == ["done together 0", "done together 1", "done together 2"]


@pytest.mark.parametrize(
    "params", [{"status": "deleted"}, {"limit": 0}, {"limit": 101}, {"before_id": "nope"}]
)
async def test_list_refuses_bad_parameters(signed_in: AsyncClient, params: dict) -> None:
    assert (await signed_in.get("/api/items", params=params)).status_code == 422


# Changing


async def test_edit_text(signed_in: AsyncClient) -> None:
    item = await capture(signed_in, "call mum")
    url = f"/api/items/{item['id']}"
    r = await signed_in.patch(url, json={"text": "call mum on Sunday"})
    assert r.status_code == 200 and r.json()["text"] == "call mum on Sunday"
    assert (await signed_in.patch(url, json={"text": "  "})).status_code == 422


async def test_empty_patch_changes_nothing(signed_in: AsyncClient) -> None:
    item = await capture(signed_in, "unchanged")
    r = await signed_in.patch(f"/api/items/{item['id']}", json={})
    assert r.status_code == 200
    assert r.json()["text"] == "unchanged" and r.json()["status"] == "open"


async def test_mark_done_and_open_again(signed_in: AsyncClient) -> None:
    item = await capture(signed_in, "water plants")
    url = f"/api/items/{item['id']}"
    done = (await signed_in.patch(url, json={"status": "done"})).json()
    assert done["status"] == "done" and done["done_at"] is not None
    assert await texts(signed_in) == []
    assert await texts(signed_in, status="done") == ["water plants"]
    reopened = (await signed_in.patch(url, json={"status": "open"})).json()
    assert reopened["status"] == "open" and reopened["done_at"] is None


async def test_bad_item_id_is_refused(signed_in: AsyncClient) -> None:
    assert (await signed_in.patch("/api/items/nope", json={})).status_code == 422
    assert (await signed_in.delete("/api/items/nope")).status_code == 422
    assert (await signed_in.delete(f"/api/items/{uuid.uuid4()}")).status_code == 404


# Deleting


async def test_delete_removes_the_item_and_the_text_as_typed(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    await capture(signed_in, "keep me")
    gone = await capture(signed_in, "temporary")
    assert (await signed_in.delete(f"/api/items/{gone['id']}")).status_code == 204
    assert await texts(signed_in) == ["keep me"]
    # The capture is gone from the database too, not only hidden.
    assert (await db.scalars(select(Capture.text))).all() == ["keep me"]
    assert await count(db, Item) == 1
    assert (await signed_in.delete(f"/api/items/{gone['id']}")).status_code == 404


async def test_capture_stays_while_another_item_still_comes_from_it(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    # Today a capture makes one item; from M2 it can make several.
    first = await capture(signed_in, "two things")
    cap_id = await db.scalar(select(Item.capture_id))
    user_id = await db.scalar(select(Item.user_id))
    db.add(Item(user_id=user_id, capture_id=cap_id, text="second thing"))
    await db.commit()

    await signed_in.delete(f"/api/items/{first['id']}")
    assert await count(db, Capture) == 1
    [other] = (await signed_in.get("/api/items")).json()
    await signed_in.delete(f"/api/items/{other['id']}")
    assert await count(db, Capture) == 0


# Privacy


async def test_users_never_see_or_change_each_others_items(
    signed_in: AsyncClient, mailer: FakeMailer
) -> None:
    mine = await capture(signed_in, "my secret thought")

    await switch_user(signed_in, mailer, OTHER)
    assert await texts(signed_in) == []
    assert await texts(signed_in, status="done") == []
    url = f"/api/items/{mine['id']}"
    # 404, not 403: another user's item looks exactly like one that does not exist.
    assert (await signed_in.patch(url, json={"text": "hacked"})).status_code == 404
    assert (await signed_in.patch(url, json={"status": "done"})).status_code == 404
    assert (await signed_in.delete(url)).status_code == 404

    await switch_user(signed_in, mailer)
    [still] = (await signed_in.get("/api/items")).json()
    assert still["text"] == "my secret thought" and still["status"] == "open"
