import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.auth.users import get_or_create_user
from brain_dump.captures import capture
from brain_dump.models import Capture, CaptureStatus, Item, ItemKind, ItemStatus
from brain_dump.text import MAX_TEXT, InvalidText


async def test_capture_keeps_text_and_makes_an_item(
    signed_in: AsyncClient, db: AsyncSession
) -> None:
    r = await signed_in.post("/api/captures", json={"text": "  buy oat milk\nand bread  "})
    assert r.status_code == 201
    item = r.json()
    assert item["text"] == "buy oat milk\nand bread"
    assert item["status"] == ItemStatus.OPEN and item["kind"] == ItemKind.NOTE
    cap = await db.scalar(select(Capture))
    stored = await db.scalar(select(Item))
    assert cap is not None and stored is not None
    assert cap.text == "buy oat milk\nand bread" and cap.status == CaptureStatus.NEW
    assert stored.capture_id == cap.id


@pytest.mark.parametrize(
    ("text", "reason"),
    [("", None), ("   \n  ", "Text is empty"), ("x" * (MAX_TEXT + 1), None)],
)
async def test_api_refuses_empty_or_too_long(
    signed_in: AsyncClient, text: str, reason: str | None
) -> None:
    r = await signed_in.post("/api/captures", json={"text": text})
    assert r.status_code == 422
    if reason:
        assert r.json()["detail"] == reason


async def test_the_rules_hold_without_the_api_too(db: AsyncSession) -> None:
    """The AI pipeline and agents call capture() directly, not through the API."""
    user = await get_or_create_user(db, "me@example.com")
    with pytest.raises(InvalidText, match="longer than"):
        await capture(db, user, "x" * (MAX_TEXT + 1))
    with pytest.raises(InvalidText, match="empty"):
        await capture(db, user, "  ")
    assert (await capture(db, user, "x" * MAX_TEXT)).text == "x" * MAX_TEXT
