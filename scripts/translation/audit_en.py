#!/usr/bin/env python3
"""Audit English definitions in a reference LOD SQLite DB for errors and anomalies.

Usage:
    python scripts/translation/audit_en.py --db source.db --out scripts/translation/out/en_anomalies.md
"""

from __future__ import annotations

import argparse
import collections
import re
import sqlite3
from pathlib import Path

REPEATED_WORD_RE = re.compile(r"\b(the|a|an|of|is|in|to|for|by|or|and)\s+\1\b", re.IGNORECASE)
APPROVED_TAG_CHARS = set("BCDFGJKNPSV-")


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit English LOD definitions")
    parser.add_argument("--db", required=True, help="Path to source SQLite DB")
    parser.add_argument(
        "--out",
        default="scripts/translation/out/en_anomalies.md",
        help="Output markdown report path",
    )
    args = parser.parse_args()

    conn = sqlite3.connect(args.db)
    try:
        rows = conn.execute(
            """
            SELECT w.id_old, w.name, t.type, d.position, d.usage, d.slots, d.grammar_code, d.case_tags, d.body
            FROM definitions d
            JOIN words w ON w.id = d.word_id
            LEFT JOIN types t ON t.id = w.type
            ORDER BY w.id_old, d.position, d.id
            """
        ).fetchall()
    finally:
        conn.close()

    anomalies: dict[str, list[tuple[int, str, int, str]]] = collections.defaultdict(list)
    for wid, name, _wtype, pos, _usage, slots, _gcode, ctags, body in rows:
        b = body or ""
        if b.count("«") != b.count("»"):
            anomalies["unbalanced_guillemets"].append((wid, name, pos, b))
        if b.count("{") != b.count("}"):
            anomalies["unbalanced_braces"].append((wid, name, pos, b))
        if "«" not in b and "»" not in b:
            anomalies["missing_guillemets"].append((wid, name, pos, b))
        if "«»" in b or "« »" in b:
            anomalies["empty_guillemets"].append((wid, name, pos, b))
        if "  " in b:
            anomalies["double_spaces"].append((wid, name, pos, b))
        if "@" in b:
            anomalies["stray_at"].append((wid, name, pos, b))
        if ctags and slots is not None:
            tag_letters = [ch for ch in ctags if ch != "-"]
            if len(tag_letters) != int(slots):
                anomalies["case_tags_slots_mismatch"].append(
                    (wid, name, pos, f"slots={slots} tags={ctags} | {b}")
                )
        if ctags:
            bad = [ch for ch in ctags if ch not in APPROVED_TAG_CHARS]
            if bad:
                anomalies["bad_case_tag_chars"].append((wid, name, pos, f"tags={ctags} | {b}"))
        if b and b[-1] not in ".?!)\"'»":
            anomalies["no_trailing_punct"].append((wid, name, pos, b))
        if REPEATED_WORD_RE.search(b):
            anomalies["repeated_word"].append((wid, name, pos, b))

    print("SUMMARY:")
    for k, v in sorted(anomalies.items(), key=lambda x: -len(x[1])):
        print(f"  {k}: {len(v)}")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Находки и аномалии в английских определениях (`source.db`)\n",
        "Автоматический первичный скан. Пополняется вручную в ходе пилота и массового перевода.\n",
    ]
    for k, v in sorted(anomalies.items(), key=lambda x: -len(x[1])):
        lines.append(f"\n## `{k}` ({len(v)})\n")
        for wid, name, pos, detail in v[:40]:
            lines.append(f"- **`{name}`** (`wid={wid}`, `pos={pos}`): `{detail}`")
        if len(v) > 40:
            lines.append(f"- _...и ещё {len(v) - 40} записей_")
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Saved: {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
