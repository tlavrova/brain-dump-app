import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.captures import capture
from brain_dump.items import update_item
from brain_dump.models import Capture, Item, ItemStatus, User
from brain_dump.text import MAX_TEXT, InvalidText
from tests.conftest import FakeMailer, post_capture, switch_user

OTHER = "second@example.com"
OPEN, DONE = ItemStatus.OPEN, ItemStatus.DONE
SOME_ID = uuid.uuid4()


async def count(db: AsyncSession, model: type) -> int:
    return await db.scalar(select(func.count()).select_from(model)) or 0


async def texts(client: AsyncClient, **params: object) -> list[str]:
    """One page of item texts."""
    r = await client.get("/api/items", params=params)
    assert r.status_code == 200, r.text
    return [i["text"] for i in r.json()]


async def page_through(client: AsyncClient, status: ItemStatus, limit: int) -> list[list[str]]:
    """Follow "next page" to the end, the way the app does. Returns the texts per page."""
    sort_by = "done_at" if status == DONE else "created_at"
    params: dict[str, object] = {"status": status, "limit": limit}
    pages: list[list[str]] = []
    for _ in range(20):
        page = (await client.get("/api/items", params=params)).json()
        if not page:
            return pages
        pages.append([i["text"] for i in page])
        params = {**params, "before": page[-1][sort_by], "before_id": page[-1]["id"]}
    raise AssertionError("paging never ended")


async def set_status(client: AsyncClient, item_id: str, status: ItemStatus) -> dict:
    r = await client.patch(f"/api/items/{item_id}", json={"status": status})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.parametrize(
    ("method", "url"),
    [
        ("POST", "/api/captures"),
        ("GET", "/api/items"),
        ("PATCH", f"/api/items/{SOME_ID}"),
        ("DELETE", f"/api/items/{SOME_ID}"),
    ],
)
async def test_every_endpoint_needs_sign_in(client: AsyncClient, method: str, url: str) -> None:
    body = {"json": {"text": "hi"}} if method in ("POST", "PATCH") else {}
    assert (await client.request(method, url, **body)).status_code == 401


# Listing and paging


async def test_open_is_newest_captured_first_and_pages(signed_in: AsyncClient) -> None:
    for n in range(5):
        await post_capture(signed_in, f"thought {n}")
    assert await page_through(signed_in, OPEN, limit=3) == [
        ["thought 4", "thought 3", "thought 2"],
        ["thought 1", "thought 0"],
    ]


async def test_done_is_most_recently_done_first_and_pages(signed_in: AsyncClient) -> None:
    ids = {}
    for name in ["captured first", "captured second", "captured third"]:
        ids[name] = (await post_capture(signed_in, name))["id"]
    # Done in a different order than captured.
    for name in ["captured second", "captured third", "captured first"]:
        await set_status(signed_in, ids[name], DONE)
    assert await page_through(signed_in, DONE, limit=2) == [
        ["captured first", "captured third"],
        ["captured second"],
    ]


@pytest.mark.parametrize(("status", "column"), [(OPEN, "created_at"), (DONE, "done_at")])
async def test_paging_never_skips_items_with_the_same_time(
    signed_in: AsyncClient, db: AsyncSession, status: ItemStatus, column: str
) -> None:
    for n in range(3):
        item = await post_capture(signed_in, f"same moment {n}")
        if status == DONE:
            await set_status(signed_in, item["id"], DONE)
    same = datetime(2026, 12, 3, 10, 0, tzinfo=UTC)
    await db.execute(update(Item).values({column: same}))
    await db.commit()

    pages = await page_through(signed_in, status, limit=1)
    assert sorted(t for page in pages for t in page) == [
        "same moment 0",
        "same moment 1",
        "same moment 2",
    ]


@pytest.mark.parametrize(
    "params", [{"status": "deleted"}, {"limit": 0}, {"limit": 101}, {"before_id": "nope"}]
)
async def test_list_refuses_bad_parameters(signed_in: AsyncClient, params: dict) -> None:
    assert (await signed_in.get("/api/items", params=params)).status_code == 422


# Changing


async def test_edit_text(signed_in: AsyncClient) -> None:
    item = await post_capture(signed_in, "call mum")
    url = f"/api/items/{item['id']}"
    r = await signed_in.patch(url, json={"text": "call mum on Sunday"})
    assert r.status_code == 200 and r.json()["text"] == "call mum on Sunday"
    assert (await signed_in.patch(url, json={"text": "  "})).status_code == 422


async def test_edit_rules_hold_without_the_api_too(db: AsyncSession, user: User) -> None:
    item = await capture(db, user, "short")
    with pytest.raises(InvalidText, match="longer than"):
        await update_item(db, user, item.id, text="x" * (MAX_TEXT + 1))


async def test_empty_patch_changes_nothing(signed_in: AsyncClient) -> None:
    item = await post_capture(signed_in, "unchanged")
    r = await signed_in.patch(f"/api/items/{item['id']}", json={})
    assert r.status_code == 200
    assert r.json()["text"] == "unchanged" and r.json()["status"] == OPEN


async def test_mark_done_and_open_again(signed_in: AsyncClient) -> None:
    item = await post_capture(signed_in, "water plants")
    done = await set_status(signed_in, item["id"], DONE)
    assert done["status"] == DONE and done["done_at"] is not None
    assert await texts(signed_in) == []
    assert await texts(signed_in, status=DONE) == ["water plants"]
    reopened = await set_status(signed_in, item["id"], OPEN)
    assert reopened["status"] == OPEN and reopened["done_at"] is None


async def test_marking_done_again_keeps_the_done_time(signed_in: AsyncClient) -> None:
    """Otherwise a repeated "done" would move the item to the top of Done."""
    item = await post_capture(signed_in, "already done")
    first = await set_status(signed_in, item["id"], DONE)
    again = await set_status(signed_in, item["id"], DONE)
    assert again["done_at"] == first["done_at"]


async def test_bad_item_id_is_refused(signed_in: AsyncClient) -> None:
    assert (await signed_in.patch("/api/items/nope", json={})).status_code == 422
    assert (await signed_in.delete("/api/items/nope")).status_code == 422
    assert (await signed_in.delete(f"/api/items/{uuid.uuid4()}")).status_code == 404


# Deleting


async def test_delete_removes_the_item_and_the_text_as_typed(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    await post_capture(signed_in, "keep me")
    gone = await post_capture(signed_in, "temporary")
    assert (await signed_in.delete(f"/api/items/{gone['id']}")).status_code == 204
    assert await texts(signed_in) == ["keep me"]
    # The capture is gone from the database too, not only hidden.
    assert (await db.scalars(select(Capture.text))).all() == ["keep me"]
    assert await count(db, Item) == 1
    assert (await signed_in.delete(f"/api/items/{gone['id']}")).status_code == 404


async def test_capture_stays_while_another_item_still_comes_from_it(
    signed_in: AsyncClient, db: AsyncSession, user: User
) -> None:
    # Today a capture makes one item; from M2 it can make several.
    first = await capture(db, user, "two things")
    db.add(Item(user_id=user.id, capture_id=first.capture_id, text="second thing"))
    await db.commit()

    await signed_in.delete(f"/api/items/{first.id}")
    assert await count(db, Capture) == 1
    [other] = (await signed_in.get("/api/items")).json()
    await signed_in.delete(f"/api/items/{other['id']}")
    assert await count(db, Capture) == 0


# Privacy


async def test_users_never_see_or_change_each_others_items(
    signed_in: AsyncClient, mailer: FakeMailer
) -> None:
    mine = await post_capture(signed_in, "my secret thought")

    await switch_user(signed_in, mailer, OTHER)
    assert await texts(signed_in) == []
    assert await texts(signed_in, status=DONE) == []
    url = f"/api/items/{mine['id']}"
    # 404, not 403: another user's item looks exactly like one that does not exist.
    assert (await signed_in.patch(url, json={"text": "hacked"})).status_code == 404
    assert (await signed_in.patch(url, json={"status": DONE})).status_code == 404
    assert (await signed_in.delete(url)).status_code == 404

    await switch_user(signed_in, mailer)
    [still] = (await signed_in.get("/api/items")).json()
    assert still["text"] == "my secret thought" and still["status"] == OPEN
