import pytest

from brain_dump.text import MAX_TEXT, InvalidText, clean_text


def test_trims_but_keeps_inner_line_breaks() -> None:
    assert clean_text("  \n buy milk\n and bread \n ") == "buy milk\n and bread"


@pytest.mark.parametrize("text", ["", " ", "\n\t "])
def test_refuses_empty(text: str) -> None:
    with pytest.raises(InvalidText, match="empty"):
        clean_text(text)


def test_length_counts_after_trimming() -> None:
    assert clean_text("  " + "x" * MAX_TEXT + "  ") == "x" * MAX_TEXT
    with pytest.raises(InvalidText, match="longer than 10,000"):
        clean_text("x" * (MAX_TEXT + 1))
