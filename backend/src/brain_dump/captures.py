"""Capturing: the way in. Saves what the user typed, exactly as written.

M2 replaces "one item, as is" with the AI pipeline; the capture itself never changes.
"""

from sqlalchemy.ext.asyncio import AsyncSession

from brain_dump.models import Capture, CaptureSource, Item, User
from brain_dump.text import clean_text


async def capture(
    db: AsyncSession, user: User, text: str, source: CaptureSource = CaptureSource.WEB
) -> Item:
    """Save a thought and the item made from it. Raises InvalidText."""
    text = clean_text(text)
    cap = Capture(user_id=user.id, text=text, source=source)
    db.add(cap)
    await db.flush()
    item = Item(user_id=user.id, capture_id=cap.id, text=text)
    db.add(item)
    await db.commit()
    return item
