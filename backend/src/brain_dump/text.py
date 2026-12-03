"""Rules for text the user writes: one place, used by every way in (API, AI pipeline, agents)."""

MAX_TEXT = 10_000


class InvalidText(ValueError):
    """The text is empty or too long. The message says which."""


def clean_text(text: str) -> str:
    """Trim spaces and line breaks at both ends; refuse empty or over-long text."""
    text = text.strip()
    if not text:
        raise InvalidText("Text is empty")
    if len(text) > MAX_TEXT:
        raise InvalidText(f"Text is longer than {MAX_TEXT:,} characters")
    return text
