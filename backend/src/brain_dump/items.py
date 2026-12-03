"""Captures and items: the domain functions the API (and later agents) call.

Every function takes the user and only ever touches that user's rows. Another
user's item is treated exactly like one that does not exist.
"""

import uuid
from datetime import datetime
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.db import utcnow
from brain_dump.models import Capture, Item, User

MAX_TEXT = 10_000
Status = Literal["open", "done"]


class EmptyText(ValueError):
    pass


def clean_text(text: str) -> str:
    text = text.strip()
    if not text:
        raise EmptyText("Text is empty")
    return text


async def capture(db: AsyncSession, user: User, text: str, source: str = "web") -> Item:
    """Save a thought as written, and the item made from it. M2 replaces "one item, as is"
    with the AI pipeline; the capture itself never changes."""
    text = clean_text(text)
    cap = Capture(user_id=user.id, text=text, source=source)
    db.add(cap)
    await db.flush()
    item = Item(user_id=user.id, capture_id=cap.id, text=text)
    db.add(item)
    await db.commit()
    return item


async def list_items(
    db: AsyncSession,
    user: User,
    status: Status = "open",
    before: datetime | None = None,
    limit: int = 50,
) -> list[Item]:
    """Newest first. Pass the last item's created_at as `before` for the next page."""
    query = select(Item).where(Item.user_id == user.id, Item.status == status)
    if before is not None:
        query = query.where(Item.created_at < before)
    query = query.order_by(Item.created_at.desc(), Item.id.desc()).limit(limit)
    return list((await db.scalars(query)).all())


async def get_item(db: AsyncSession, user: User, item_id: uuid.UUID) -> Item | None:
    return await db.scalar(select(Item).where(Item.id == item_id, Item.user_id == user.id))


async def update_item(
    db: AsyncSession,
    user: User,
    item_id: uuid.UUID,
    *,
    text: str | None = None,
    status: Status | None = None,
) -> Item | None:
    item = await get_item(db, user, item_id)
    if item is None:
        return None
    if text is not None:
        item.text = clean_text(text)
    if status is not None and status != item.status:
        item.status = status
        item.done_at = utcnow() if status == "done" else None
    await db.commit()
    return item


async def delete_item(db: AsyncSession, user: User, item_id: uuid.UUID) -> bool:
    item = await get_item(db, user, item_id)
    if item is None:
        return False
    await db.delete(item)
    await db.commit()
    return True
