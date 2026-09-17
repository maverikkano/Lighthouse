from __future__ import annotations

from lighthouse.services.chunking import chunk_text, is_heading


def char_counter(text: str) -> int:
    return len(text)


def test_short_text_is_a_single_chunk():
    chunks = chunk_text("A short policy.", max_tokens=1000, counter=char_counter)

    assert len(chunks) == 1
    assert chunks[0].start == 0
    assert chunks[0].end == len("A short policy.")


def test_empty_text_yields_no_chunks():
    assert chunk_text("", max_tokens=10, counter=char_counter) == []


def test_splits_before_a_section_heading():
    text = (
        "PRIVACY POLICY\n"
        + "A" * 80
        + "\n\nDATA SHARING\n"
        + "B" * 80
        + "\n\nRETENTION\n"
        + "C" * 80
    )

    chunks = chunk_text(text, max_tokens=100, counter=char_counter)

    assert len(chunks) >= 2
    assert all(chunk.text == text[chunk.start : chunk.end] for chunk in chunks)
    headings = [chunk for chunk in chunks if chunk.start > 0 and chunk.text.lstrip().split("\n")[0] in {"DATA SHARING", "RETENTION"}]
    assert headings, "expected at least one chunk to begin at a heading"


def test_falls_back_to_boundaries_without_headings():
    text = " ".join(f"This is sentence number {index} about data handling." for index in range(60))

    chunks = chunk_text(text, max_tokens=120, counter=char_counter)

    assert len(chunks) > 1
    assert chunks[0].start == 0
    assert chunks[-1].end == len(text)
    assert all(char_counter(chunk.text) <= 120 for chunk in chunks)
    assert all(chunk.text == text[chunk.start : chunk.end] for chunk in chunks)


def test_deterministic():
    text = " ".join(f"Clause {index}." for index in range(50))
    first = chunk_text(text, max_tokens=60, counter=char_counter)
    second = chunk_text(text, max_tokens=60, counter=char_counter)
    assert first == second


def test_heading_detection():
    assert is_heading("1. Information We Collect")
    assert is_heading("SECTION 4")
    assert is_heading("DATA RETENTION")
    assert not is_heading("We collect your email address.")
    assert not is_heading("")
