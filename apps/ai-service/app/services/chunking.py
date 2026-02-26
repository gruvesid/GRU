"""
Document chunking strategies for RAG indexing.
Phase 1.2 of Orbit Implementation Roadmap.
"""
import re
from dataclasses import dataclass
from typing import List, Optional


@dataclass
class ChunkResult:
    """A single chunk with optional metadata."""
    text: str
    chunk_index: int = 0
    total_chunks: int = 0
    section_title: Optional[str] = None


class ChunkingStrategy:
    """Chunking strategies for different document types."""

    @staticmethod
    def recursive(
        text: str,
        chunk_size: int = 1000,
        overlap: int = 200,
        separators: Optional[List[str]] = None,
    ) -> List[ChunkResult]:
        """
        Recursively split text by separators, trying to keep semantic units together.
        Default separators: paragraph, line, sentence, word.
        """
        if not text or not text.strip():
            return []
        text = text.strip()
        if len(text) <= chunk_size:
            return [ChunkResult(text=text, chunk_index=0, total_chunks=1)]

        if separators is None:
            separators = ["\n\n", "\n", ". ", " "]

        def _split(s: str, seps: List[str]) -> List[str]:
            if not s.strip():
                return []
            if not seps:
                chunks = []
                for i in range(0, len(s), chunk_size - overlap):
                    chunk = s[i : i + chunk_size]
                    if chunk.strip():
                        chunks.append(chunk)
                return chunks
            sep = seps[0]
            parts = s.split(sep)
            if len(parts) == 1:
                return _split(s, seps[1:])
            result = []
            current = ""
            for part in parts:
                candidate = (current + sep + part) if current else part
                if len(candidate) <= chunk_size:
                    current = candidate
                else:
                    if current.strip():
                        result.append(current.strip())
                    if len(part) > chunk_size:
                        result.extend(_split(part, seps[1:]))
                        current = ""
                    else:
                        overlap_text = current[-overlap:] if overlap and len(current) > overlap else ""
                        current = overlap_text + sep + part if overlap_text else part
            if current.strip():
                result.append(current.strip())
            return result

        raw = _split(text, separators)
        if not raw:
            # Fallback: fixed-size chunks
            raw = [text[i : i + chunk_size] for i in range(0, len(text), chunk_size - overlap)]
            raw = [c.strip() for c in raw if c.strip()]

        return [
            ChunkResult(text=t, chunk_index=i, total_chunks=len(raw))
            for i, t in enumerate(raw)
        ]

    @staticmethod
    def by_headers(text: str, min_chunk_chars: int = 100) -> List[ChunkResult]:
        """
        Split by markdown headers (# ## ### etc). Preserves section structure.
        """
        if not text or not text.strip():
            return []
        text = text.strip()

        # Match headers: # Title, ## Section, ### Subsection
        header_pattern = re.compile(r"^(#{1,6})\s+(.+)$", re.MULTILINE)
        parts: List[tuple[str, str]] = []
        last_end = 0
        current_title = "Introduction"

        for m in header_pattern.finditer(text):
            header_text = text[last_end : m.start()].strip()
            if header_text and len(header_text) >= min_chunk_chars:
                parts.append((current_title, header_text))
            current_title = m.group(2).strip()
            last_end = m.end()

        if last_end < len(text):
            header_text = text[last_end:].strip()
            if header_text:
                parts.append((current_title, header_text))

        if not parts:
            # No headers found, fall back to recursive
            return ChunkingStrategy.recursive(text)

        total = len(parts)
        return [
            ChunkResult(text=t, chunk_index=i, total_chunks=total, section_title=title)
            for i, (title, t) in enumerate(parts)
        ]

    @staticmethod
    def fixed_size(
        text: str,
        words_per_chunk: int = 800,
        overlap: int = 80,
    ) -> List[ChunkResult]:
        """
        Split by fixed word count with overlap. Matches original Orbit chunking.
        """
        if not text or not text.strip():
            return []
        words = text.split()
        if not words:
            return [ChunkResult(text=text[:3000], chunk_index=0, total_chunks=1)]

        step = max(1, words_per_chunk - overlap)
        chunks: List[str] = []
        i = 0
        while i < len(words):
            chunk = " ".join(words[i : i + words_per_chunk])
            if chunk.strip():
                chunks.append(chunk)
            if i + words_per_chunk >= len(words):
                break
            i += step

        if not chunks:
            chunks = [text[:3000]]

        return [
            ChunkResult(text=c, chunk_index=j, total_chunks=len(chunks))
            for j, c in enumerate(chunks)
        ]


def chunk_for_indexing(
    text: str,
    filename: str = "",
    strategy: str = "auto",
) -> List[ChunkResult]:
    """
    Chunk text for indexing. Strategy:
    - "auto": by_headers if markdown-like (md/txt with #), else recursive
    - "recursive": recursive split
    - "headers": by_headers
    - "fixed": fixed word count
    """
    if not text or not text.strip():
        return []

    ext = (filename.rsplit(".", 1)[-1].lower() if "." in filename else "")
    is_markdown = ext in ("md", "markdown", "rst") or (
        ext in ("txt", "") and bool(re.search(r"^#{1,6}\s+\w", text, re.MULTILINE))
    )

    if strategy == "auto":
        strategy = "headers" if is_markdown else "recursive"

    if strategy == "headers":
        return ChunkingStrategy.by_headers(text)
    if strategy == "recursive":
        return ChunkingStrategy.recursive(text, chunk_size=1000, overlap=200)
    if strategy == "fixed":
        return ChunkingStrategy.fixed_size(text, words_per_chunk=800, overlap=80)

    return ChunkingStrategy.recursive(text)
