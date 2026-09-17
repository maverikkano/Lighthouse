"""Chunk long policies on section headings.

Target is ~``chunk_token_target`` tokens per chunk. We split before a section
heading whenever one is close to the budget. When no heading is available we
fall back to sentence/whitespace boundaries, overlapping by one segment so a
clause is not cut in half.

Every chunk records its exact ``start``/``end`` into the original text, so
findings translate back to absolute offsets without re-extracting anything.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Callable

NUMBERED_HEADING = re.compile(r"^\s*\d+(?:\.\d+)*[.)]?\s+\S")
NAMED_HEADING = re.compile(r"^\s*(?:section|article|clause)\s+\d+", re.IGNORECASE)
UPPER_HEADING = re.compile(r"^[A-Z][A-Z0-9 ,&'()/.-]{2,}$")
SENTENCE_BOUNDARY = re.compile(r"(?<=[.!?])\s+")
WORD = re.compile(r"\S+\s*")


@lru_cache
def _encoding():
    import tiktoken

    return tiktoken.get_encoding("cl100k_base")


def count_tokens(text: str) -> int:
    return len(_encoding().encode(text))


@dataclass(frozen=True)
class Chunk:
    text: str
    start: int
    end: int


def is_heading(line: str) -> bool:
    stripped = line.strip()
    if not stripped or len(stripped) > 120:
        return False
    if NUMBERED_HEADING.match(stripped) or NAMED_HEADING.match(stripped):
        return True
    if stripped.endswith((".", ",", ";", ":")):
        return False
    return bool(UPPER_HEADING.match(stripped))


def _split_long_line(
    line: str, max_tokens: int, counter: Callable[[str], int]
) -> list[tuple[str, int]]:
    """Split one over-budget line at sentence, then word, boundaries."""

    boundaries = [0]
    for match in SENTENCE_BOUNDARY.finditer(line):
        boundaries.append(match.end())
    boundaries.append(len(line))

    pieces: list[tuple[str, int]] = []
    piece_start = 0
    previous = 0
    for boundary in boundaries[1:]:
        candidate = line[piece_start:boundary]
        if counter(candidate) > max_tokens and previous > piece_start:
            pieces.append((line[piece_start:previous], piece_start))
            piece_start = previous
        previous = boundary

    remainder = line[piece_start:]
    if counter(remainder) <= max_tokens:
        if remainder:
            pieces.append((remainder, piece_start))
        return pieces

    # A single sentence still overflows: fall back to word boundaries.
    word_start = piece_start
    cursor = piece_start
    for match in WORD.finditer(line, piece_start):
        end = match.end()
        if counter(line[word_start:end]) > max_tokens and cursor > word_start:
            pieces.append((line[word_start:cursor], word_start))
            word_start = cursor
        cursor = end
    if word_start < len(line):
        pieces.append((line[word_start:], word_start))
    return pieces


def _segments(
    text: str, max_tokens: int, counter: Callable[[str], int]
) -> list[tuple[str, int]]:
    """Exact substrings of ``text`` with their start offset, each within budget."""

    segments: list[tuple[str, int]] = []
    cursor = 0
    for line in text.splitlines(keepends=True):
        if line and counter(line) > max_tokens:
            segments.extend(_split_long_line(line, max_tokens, counter))
        else:
            segments.append((line, cursor))
        cursor += len(line)
    return segments


def chunk_text(
    text: str,
    max_tokens: int,
    counter: Callable[[str], int] | None = None,
) -> list[Chunk]:
    counter = counter or count_tokens
    if not text:
        return []
    if counter(text) <= max_tokens:
        return [Chunk(text=text, start=0, end=len(text))]

    segments = _segments(text, max_tokens, counter)
    if not segments:
        return [Chunk(text=text, start=0, end=len(text))]

    chunks: list[Chunk] = []
    index = 0
    while index < len(segments):
        start = segments[index][1]
        end = start
        used = 0
        cursor = index
        broke_on_heading = False

        while cursor < len(segments):
            segment, segment_start = segments[cursor]
            segment_tokens = counter(segment)
            over_budget = used + segment_tokens > max_tokens
            if used > 0 and is_heading(segment) and (over_budget or used >= max_tokens // 2):
                broke_on_heading = True
                break
            if used > 0 and over_budget:
                break
            used += segment_tokens
            end = segment_start + len(segment)
            cursor += 1

        if cursor == index:
            end = segments[index][1] + len(segments[index][0])
            cursor = index + 1

        chunks.append(Chunk(text=text[start:end], start=start, end=end))

        if cursor >= len(segments):
            break
        # Overlap one segment only when we could not break on a heading.
        index = cursor if broke_on_heading else max(index + 1, cursor - 1)

    return chunks
