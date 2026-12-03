"""HTTP routes for capturing and for items."""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field

from brain_dump import captures, items
from brain_dump.api.deps import CurrentUser, DbDep
from brain_dump.models import ItemStatus
from brain_dump.text import MAX_TEXT, InvalidText

router = APIRouter(prefix="/api")

# Checked here for a quick answer and the API docs; text.clean_text is the real rule.
TextField = Annotated[str, Field(min_length=1, max_length=MAX_TEXT)]


class CaptureIn(BaseModel):
    text: TextField


class ItemPatch(BaseModel):
    text: TextField | None = None
    status: ItemStatus | None = None


class ItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: str
    text: str
    status: str
    done_at: datetime | None
    created_at: datetime
    updated_at: datetime


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Item not found")


def _invalid(e: InvalidText) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e))


@router.post("/captures", status_code=status.HTTP_201_CREATED)
async def create_capture(body: CaptureIn, user: CurrentUser, db: DbDep) -> ItemOut:
    try:
        item = await captures.capture(db, user, body.text)
    except InvalidText as e:
        raise _invalid(e) from None
    return ItemOut.model_validate(item)


@router.get("/items")
async def list_items(
    user: CurrentUser,
    db: DbDep,
    status: ItemStatus = ItemStatus.OPEN,
    before: datetime | None = None,
    before_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[ItemOut]:
    found = await items.list_items(
        db, user, status=status, before=before, before_id=before_id, limit=limit
    )
    return [ItemOut.model_validate(i) for i in found]


@router.patch("/items/{item_id}")
async def update_item(item_id: uuid.UUID, body: ItemPatch, user: CurrentUser, db: DbDep) -> ItemOut:
    try:
        item = await items.update_item(db, user, item_id, text=body.text, status=body.status)
    except InvalidText as e:
        raise _invalid(e) from None
    if item is None:
        raise _not_found()
    return ItemOut.model_validate(item)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(item_id: uuid.UUID, user: CurrentUser, db: DbDep) -> None:
    if not await items.delete_item(db, user, item_id):
        raise _not_found()
