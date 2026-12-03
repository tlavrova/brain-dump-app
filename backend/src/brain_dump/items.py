"""Captures and items: the domain functions the API (and later agents) call.

Every function takes the user and only ever touches that user's rows. Another
user's item is treated exactly like one that does not exist.
"""

import uuid
from datetime import datetime
from typing import Literal

from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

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
    before_id: uuid.UUID | None = None,
    limit: int = 50,
) -> list[Item]:
    """Open: newest captured first. Done: most recently done first.

    For the next page pass the last item's sort time (created_at, or done_at for Done)
    and its id. Paging on (time, id), not time alone, so two items with the same time
    are never skipped at a page boundary.
    """
    when = sort_time(status)
    query = select(Item).where(Item.user_id == user.id, Item.status == status)
    if before is not None and before_id is not None:
        query = query.where(or_(when < before, and_(when == before, Item.id < before_id)))
    elif before is not None:
        query = query.where(when < before)
    query = query.order_by(when.desc(), Item.id.desc()).limit(limit)
    return list((await db.scalars(query)).all())


def sort_time(status: Status) -> InstrumentedAttribute[datetime | None]:
    """The time a list is sorted by: when it was done for Done, when captured for Open."""
    return Item.done_at if status == "done" else Item.created_at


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
    """Delete the item, and its capture once no other item comes from it.

    Otherwise the text as typed would stay in the database after the user deleted it.
    """
    item = await get_item(db, user, item_id)
    if item is None:
        return False
    capture_id = item.capture_id
    await db.delete(item)
    await db.flush()
    if capture_id is not None:
        others = await db.scalar(
            select(func.count()).select_from(Item).where(Item.capture_id == capture_id)
        )
        if not others:
            await db.execute(
                delete(Capture).where(Capture.id == capture_id, Capture.user_id == user.id)
            )
    await db.commit()
    return True
