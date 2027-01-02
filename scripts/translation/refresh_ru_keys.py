#!/usr/bin/env python3
"""Refresh and normalize Russian LOD `keys` from `«...»` terms in a JSONL batch.

- Single-word Cyrillic terms are lemmatized with `pymorphy3` (when installed and not disabled).
- Multi-word phrases are preserved verbatim (lowercased, whitespace-normalized) so word
  agreement is not broken.
- Enforces `validate_ru.py` key rules: non-empty, unique, stripped, <= 64 chars.
- Never overwrites the input file; optionally writes updated JSONL to `--out` and a diff
  summary to `--report`.

Usage:
    python scripts/translation/refresh_ru_keys.py --in ru.jsonl --out ru_refreshed.jsonl --report diff.md
    python scripts/translation/refresh_ru_keys.py --in ru.jsonl --dry-run
    python scripts/translation/refresh_ru_keys.py --in ru.jsonl --from-existing --out ru_refreshed.jsonl
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any

KEY_RE = re.compile(r"«([^»]+)»")
SINGLE_CYR_WORD_RE = re.compile(r"^[а-яё-]+$", re.IGNORECASE)
MAX_KEY_LEN = 64


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as f:
        for idx, line in enumerate(f, start=1):
            s = line.strip()
            if not s:
                continue
            try:
                items.append(json.loads(s))
            except json.JSONDecodeError as exc:
                raise SystemExit(f"Invalid JSON in {path}:{idx}: {exc}") from exc
    return items


def write_jsonl(path: Path, items: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        for item in items:
            f.write(json.dumps(item, ensure_ascii=False) + "\n")


def init_morph(enabled: bool) -> Any | None:
    if not enabled:
        return None
    try:
        import pymorphy3  # type: ignore[import-not-found]
    except ImportError:
        print(
            "Warning: pymorphy3 is not installed — skipping lemmatization "
            "(install with `pip install pymorphy3` or pass `--no-lemma`)."
        )
        return None
    return pymorphy3.MorphAnalyzer()


def normalize_key(raw: str, morph: Any | None) -> str:
    s = " ".join(raw.strip().strip(".,;:!?\"'()[]«»").split()).lower()
    if not s:
        return ""
    if morph is not None and " " not in s and SINGLE_CYR_WORD_RE.match(s):
        parsed = morph.parse(s)
        if parsed:
            s = parsed[0].normal_form
    return s[:MAX_KEY_LEN].strip()


def compute_keys(
    row: dict[str, Any],
    morph: Any | None,
    from_existing: bool,
) -> list[str]:
    if from_existing:
        raw_terms = [str(k) for k in row.get("keys", []) if k is not None]
    else:
        raw_terms = KEY_RE.findall(str(row.get("body", "")))

    seen: set[str] = set()
    out: list[str] = []
    for raw in raw_terms:
        norm = normalize_key(raw, morph)
        if norm and norm not in seen:
            seen.add(norm)
            out.append(norm)
    return out


def format_diff_report(diffs: list[tuple[str, list[str], list[str]]]) -> str:
    lines = [
        "# Russian Keys Refresh Diff",
        "",
        f"Changed rows: {len(diffs)}",
        "",
    ]
    for tag, old_k, new_k in diffs:
        lines.append(f"- `{tag}`")
        lines.append(f"  - old: {old_k}")
        lines.append(f"  - new: {new_k}")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh and lemmatize RU LOD keys.")
    parser.add_argument("--in", dest="inp", type=Path, required=True, help="Input RU JSONL file")
    parser.add_argument("--out", type=Path, default=None, help="Output JSONL path")
    parser.add_argument("--report", type=Path, default=None, help="Optional Markdown diff report")
    parser.add_argument(
        "--from-existing",
        action="store_true",
        help="Normalize existing `keys` field instead of re-extracting from `«...»` in `body`",
    )
    parser.add_argument("--no-lemma", action="store_true", help="Disable pymorphy3 lemmatization")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print summary and sample diffs without writing output JSONL",
    )
    args = parser.parse_args()

    rows = load_jsonl(args.inp)
    morph = init_morph(not args.no_lemma)

    diffs: list[tuple[str, list[str], list[str]]] = []
    empty_after: list[str] = []
    updated_rows: list[dict[str, Any]] = []

    for row in rows:
        wid = row.get("wid", "?")
        pos = row.get("position", "?")
        tag = f"{wid}/{pos}"
        old_keys = [str(k) for k in row.get("keys", [])]
        new_keys = compute_keys(row, morph, args.from_existing)

        if not new_keys:
            empty_after.append(tag)
            new_keys = old_keys

        if new_keys != old_keys:
            diffs.append((tag, old_keys, new_keys))

        new_row = dict(row)
        new_row["keys"] = new_keys
        updated_rows.append(new_row)

    print(
        f"Processed {len(rows)} rows: {len(diffs)} changed, "
        f"{len(empty_after)} had no extractable keys (kept old)."
    )
    for tag, old_k, new_k in diffs[:15]:
        print(f"  {tag}: {old_k} -> {new_k}")
    if len(diffs) > 15:
        print(f"  ... and {len(diffs) - 15} more.")

    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(format_diff_report(diffs), encoding="utf-8", newline="\n")
        print(f"Diff report written to {args.report}")

    if args.out and not args.dry_run:
        write_jsonl(args.out, updated_rows)
        print(f"Updated JSONL written to {args.out}")


if __name__ == "__main__":
    main()
