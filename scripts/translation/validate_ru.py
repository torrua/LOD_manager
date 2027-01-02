#!/usr/bin/env python3
"""Validate translated Russian LOD definitions JSONL against reference source JSONL.

Checks:
1. Exact parity on (wid, position, usage, grammar, case_tags).
2. Exact multiset of standalone uppercase Latin variable tags (B,C,D,F,G,J,K,N,P,S,V).
3. Explicit detection of Cyrillic homoglyphs (В, С, К, Р) used as variable tokens.
4. Byte-for-byte preservation of all {xref} fragments.
5. Presence of «...» guillemets whenever source body has them.
6. No '@' character, usage <= 64 chars, keys non-empty, unique, <= 64 chars.

Usage:
    python scripts/translation/validate_ru.py --src scripts/translation/out/pilot_sample.jsonl --ru pilot_ru.jsonl
"""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

APPROVED_TAGS = "BCDFGJKNPSV"
TAG_RE = re.compile(rf"(?<![A-Za-zА-Яа-яЁё0-9_])([{APPROVED_TAGS}])(?![A-Za-zА-Яа-яЁё0-9_])")
CYR_HOMOGLYPHS = {
    "В": "B",  # U+0412 -> U+0042
    "С": "C",  # U+0421 -> U+0043
    "К": "K",  # U+041A -> U+004B
    "Р": "P",  # U+0420 -> U+0050
}
CYR_HOMOGLYPH_RE = re.compile(r"(?<![A-Za-zА-Яа-яЁё0-9_])([ВСКР])(?![A-Za-zА-Яа-яЁё0-9_])")
XREF_RE = re.compile(r"\{[^{}]+\}")
INF_AFTER_VAR_RE = re.compile(
    rf"^[{APPROVED_TAGS}]\s+(?:\([^)]*\)\s+|не\s+|всё ещё\s+)?«?([а-яё]+(?:ть|ться|ти|чь))\b"
)
INF_FALSE_POSITIVES = {
    "почти",
    "часть",
    "власть",
    "путь",
    "мать",
    "смерть",
    "суть",
    "сеть",
    "нить",
    "медь",
    "есть",
    "ответственность",
    "обязанность",
    "плоскость",
    "шерсть",
    "должность",
}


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


def norm_opt(val: Any) -> str | None:
    if val is None:
        return None
    s = str(val).strip()
    return s or None


def strip_xrefs(text: str) -> str:
    # Also ignore English source typo "C.f." (for "Cf.") so 'C' is not counted as a slot variable.
    return re.sub(r"\bC\.f\.", "Cf.", XREF_RE.sub("", text))


def validate_pair(src: dict[str, Any], ru: dict[str, Any]) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    wid = src["wid"]
    pos = src["position"]
    tag = f"wid={wid} pos={pos}"

    for field in ("usage", "grammar", "case_tags"):
        if norm_opt(src.get(field)) != norm_opt(ru.get(field)):
            errors.append(
                f"{tag}: field '{field}' mismatch (src={src.get(field)!r}, ru={ru.get(field)!r})"
            )

    if ru.get("language") not in (None, "ru"):
        errors.append(f"{tag}: unexpected language={ru.get('language')!r}")

    body_en = str(src.get("body_en") or src.get("body") or "")
    body_ru = str(ru.get("body") or "").strip()
    if not body_ru:
        errors.append(f"{tag}: empty body")
        return errors, warnings

    if "@" in body_ru:
        errors.append(f"{tag}: forbidden '@' in body")

    usage_ru = norm_opt(ru.get("usage"))
    if usage_ru and len(usage_ru) > 64:
        errors.append(f"{tag}: usage exceeds 64 chars ({len(usage_ru)})")

    # Check {xref} preservation
    src_xrefs = Counter(XREF_RE.findall(body_en))
    ru_xrefs = Counter(XREF_RE.findall(body_ru))
    if src_xrefs != ru_xrefs:
        errors.append(f"{tag}: xref mismatch (src={dict(src_xrefs)}, ru={dict(ru_xrefs)})")

    # Check Latin variable tags (outside {xref})
    en_no_xref = strip_xrefs(body_en)
    ru_no_xref = strip_xrefs(body_ru)
    src_tags = Counter(TAG_RE.findall(en_no_xref))
    ru_tags = Counter(TAG_RE.findall(ru_no_xref))
    if src_tags != ru_tags:
        errors.append(f"{tag}: variable tags mismatch (src={dict(src_tags)}, ru={dict(ru_tags)})")

    # Detect Cyrillic homoglyphs standing alone as uppercase variable tokens
    bad_cyr: list[str] = []
    warn_cyr: list[str] = []
    for m in CYR_HOMOGLYPH_RE.finditer(ru_no_xref):
        ch = m.group(1)
        pos_idx = m.start(1)
        prefix = ru_no_xref[:pos_idx].rstrip()
        is_sentence_start = not prefix or prefix.endswith((".", "!", "?", "—", ":"))
        if is_sentence_start and ch in ("В", "С", "К") and src_tags == ru_tags:
            warn_cyr.append(ch)
        else:
            bad_cyr.append(f"{ch}->{CYR_HOMOGLYPHS[ch]}")
    if bad_cyr:
        errors.append(f"{tag}: Cyrillic homoglyph variable(s) found: {', '.join(bad_cyr)}")
    if warn_cyr:
        warnings.append(
            f"{tag}: uppercase Russian preposition(s) at sentence start ({', '.join(warn_cyr)}) — double-check not homoglyph"
        )

    # Check guillemets
    if "«" in body_en and "»" in body_en and not ("«" in body_ru and "»" in body_ru):
        errors.append(f"{tag}: missing «...» guillemets in Russian body")

    # Check keys
    keys = ru.get("keys")
    if not isinstance(keys, list) or len(keys) == 0:
        warnings.append(f"{tag}: keys list is empty")
    else:
        seen_keys: set[str] = set()
        for k in keys:
            if not isinstance(k, str):
                errors.append(f"{tag}: non-string key {k!r}")
                continue
            ks = k.strip()
            if not ks:
                errors.append(f"{tag}: empty key entry")
            elif len(ks) > 64:
                errors.append(f"{tag}: key exceeds 64 chars: {ks!r}")
            elif "@" in ks:
                errors.append(f"{tag}: forbidden '@' in key: {ks!r}")
            elif ks in seen_keys:
                warnings.append(f"{tag}: duplicate key {ks!r}")
            else:
                seen_keys.add(ks)

    if len(body_ru) > 250:
        warnings.append(f"{tag}: long body ({len(body_ru)} chars)")

    inf_match = INF_AFTER_VAR_RE.match(body_ru)
    if inf_match and inf_match.group(1) not in INF_FALSE_POSITIVES:
        warnings.append(
            f"{tag}: possible infinitive '{inf_match.group(1)}' after slot variable (use 3rd-person finite verb)"
        )

    return errors, warnings


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Russian LOD translation JSONL")
    parser.add_argument("--src", required=True, help="Source reference JSONL from export_layers.py")
    parser.add_argument("--ru", required=True, help="Translated Russian JSONL")
    parser.add_argument("--max-errors", type=int, default=50, help="Max errors to print")
    args = parser.parse_args()

    src_items = load_jsonl(Path(args.src))
    ru_items = load_jsonl(Path(args.ru))

    src_map = {(int(r["wid"]), int(r["position"])): r for r in src_items}
    ru_map = {(int(r["wid"]), int(r["position"])): r for r in ru_items}

    all_errors: list[str] = []
    all_warnings: list[str] = []

    missing = set(src_map) - set(ru_map)
    extra = set(ru_map) - set(src_map)
    if missing:
        all_errors.append(f"Missing {len(missing)} row(s) from translation")
    if extra:
        all_errors.append(f"Unexpected {len(extra)} extra row(s) in translation")

    for key in sorted(set(src_map) & set(ru_map)):
        errs, warns = validate_pair(src_map[key], ru_map[key])
        all_errors.extend(errs)
        all_warnings.extend(warns)

    print(f"Checked {len(set(src_map) & set(ru_map))} matched rows (src={len(src_map)}, ru={len(ru_map)})")
    print(f"Errors: {len(all_errors)} | Warnings: {len(all_warnings)}")

    for msg in all_errors[: args.max_errors]:
        print(f"  [ERROR] {msg}")
    if len(all_errors) > args.max_errors:
        print(f"  ... and {len(all_errors) - args.max_errors} more errors")

    for msg in all_warnings[:20]:
        print(f"  [WARN]  {msg}")
    if len(all_warnings) > 20:
        print(f"  ... and {len(all_warnings) - 20} more warnings")

    return 1 if all_errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
