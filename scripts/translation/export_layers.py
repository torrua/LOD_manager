#!/usr/bin/env python3
"""Export reference LOD SQLite definitions into layered JSONL files for Russian translation.

Usage:
    python scripts/translation/export_layers.py --db export.db --out scripts/translation/out
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from pathlib import Path
from typing import Any

KEY_PATTERN = re.compile(r"(?<=«)(.+?)(?=»)")


def extract_en_keys(body: str) -> list[str]:
    seen: dict[str, None] = {}
    for m in KEY_PATTERN.findall(body or ""):
        k = m.strip()
        if k:
            seen.setdefault(k, None)
    return list(seen.keys())


def format_grammar(slots: int | None, grammar_code: str | None) -> str | None:
    s = "" if slots is None else str(slots)
    g = (grammar_code or "").strip()
    combined = f"{s}{g}"
    return combined or None


def classify_layer(type_name: str | None, type_x: str | None, group: str | None) -> str:
    t = (type_name or "").strip().lower()
    tx = (type_x or "").strip().lower()
    g = (group or "").strip().lower()
    if tx == "affix" or t == "afx":
        return "layer2_affixes"
    if g == "cpx" or "cpx" in t:
        return "layer3_complexes"
    return "layer1_primitives"


def load_rows(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    cur = conn.execute(
        """
        SELECT
            d.id,
            w.id_old,
            w.id AS word_db_id,
            w.name,
            t.type AS type_name,
            t.type_x,
            t."group" AS type_group,
            w.origin,
            w.origin_x,
            d.position,
            d.usage,
            d.slots,
            d.grammar_code,
            d.case_tags,
            d.body
        FROM definitions d
        JOIN words w ON w.id = d.word_id
        LEFT JOIN types t ON t.id = w.type
        WHERE COALESCE(d.language, 'en') = 'en'
          AND (w.event_end IS NULL)
        ORDER BY w.id_old, d.position, d.id
        """
    )
    cols = [c[0] for c in cur.description]
    rows: list[dict[str, Any]] = []
    seen_wid_pos: set[tuple[int, int]] = set()
    for raw in cur.fetchall():
        r = dict(zip(cols, raw, strict=False))
        wid = int(r["id_old"])
        pos = int(r["position"])
        if (wid, pos) in seen_wid_pos:
            continue
        seen_wid_pos.add((wid, pos))
        rows.append(
            {
                "wid": wid,
                "position": pos,
                "word": r["name"],
                "type": r["type_name"],
                "type_x": r["type_x"],
                "group": r["type_group"],
                "origin": r["origin"],
                "origin_x": r["origin_x"],
                "usage": r["usage"],
                "grammar": format_grammar(r["slots"], r["grammar_code"]),
                "case_tags": r["case_tags"],
                "body_en": r["body"],
                "en_keys": extract_en_keys(r["body"]),
                "layer": classify_layer(r["type_name"], r["type_x"], r["type_group"]),
            }
        )
    return rows


def build_pilot(rows: list[dict[str, Any]], limit: int = 250) -> list[dict[str, Any]]:
    buckets: dict[str, list[dict[str, Any]]] = {
        "usage_po_pu": [],
        "xref": [],
        "affix": [],
        "little": [],
        "complex": [],
        "primitive": [],
    }
    for r in rows:
        usage = (r["usage"] or "").strip().lower()
        body = r["body_en"] or ""
        t = (r["type"] or "").lower()
        if any(usage.startswith(p) for p in ("po %", "po nu %", "pu %", "lopo %", "lopu %")):
            buckets["usage_po_pu"].append(r)
        elif "{" in body and "}" in body:
            buckets["xref"].append(r)
        elif r["layer"] == "layer2_affixes":
            buckets["affix"].append(r)
        elif "little" in t or t == "lw":
            buckets["little"].append(r)
        elif r["layer"] == "layer3_complexes":
            buckets["complex"].append(r)
        elif r["case_tags"]:
            buckets["primitive"].append(r)

    quotas = {
        "primitive": 60,
        "usage_po_pu": 60,
        "xref": 40,
        "affix": 30,
        "little": 30,
        "complex": 30,
    }
    chosen: list[dict[str, Any]] = []
    seen: set[tuple[int, int]] = set()
    for name, q in quotas.items():
        taken = 0
        for r in buckets[name]:
            key = (r["wid"], r["position"])
            if key in seen:
                continue
            seen.add(key)
            chosen.append(r)
            taken += 1
            if taken >= q or len(chosen) >= limit:
                break
    return chosen


def write_jsonl(path: Path, items: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as f:
        for item in items:
            f.write(json.dumps(item, ensure_ascii=False) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Export LOD definitions by translation layer")
    parser.add_argument("--db", required=True, help="Path to reference SQLite DB (e.g. export.db)")
    parser.add_argument(
        "--out",
        default="scripts/translation/out",
        help="Output directory for JSONL files",
    )
    args = parser.parse_args()

    db_path = Path(args.db)
    if not db_path.exists():
        raise SystemExit(f"Database not found: {db_path}")

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(db_path))
    try:
        rows = load_rows(conn)
    finally:
        conn.close()

    by_layer: dict[str, list[dict[str, Any]]] = {
        "layer1_primitives": [],
        "layer2_affixes": [],
        "layer3_complexes": [],
    }
    for r in rows:
        by_layer[r["layer"]].append(r)

    for layer_name, items in by_layer.items():
        write_jsonl(out_dir / f"{layer_name}.jsonl", items)
        print(f"{layer_name}.jsonl: {len(items)} rows")

    pilot = build_pilot(rows, limit=250)
    write_jsonl(out_dir / "pilot_sample.jsonl", pilot)
    print(f"pilot_sample.jsonl: {len(pilot)} rows")
    print(f"Total active EN definitions exported: {len(rows)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
