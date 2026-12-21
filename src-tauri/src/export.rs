//! HTML export for the Loglan Online Dictionary.
//!
//! # Performance
//! Uses 4 bulk queries (words, definitions, affixes, used-in) instead of N+1
//! per-word queries. With 10 000 words the old approach ran ~30 000 individual
//! SQL statements; the new approach runs 4 bulk queries.

use rusqlite::{Connection, params};
use std::collections::HashMap;
use std::fmt::Write;

struct WordRow {
    id: i64,
    name: String,
    type_name: Option<String>,
    source: Option<String>,
    year: Option<String>,
    rank: Option<String>,
    match_: Option<String>,
    origin: Option<String>,
    origin_x: Option<String>,
    notes: Option<String>,
}

// Moved out of function to appease clippy `items_after_statements`.
type DefRow = (Option<String>, Option<String>, String, Option<String>);

const TEMPLATE: &str = include_str!("../../src/lib/api/export-template.html");

fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn fmt_body(s: &str) -> String {
    let s = esc(s).replace("--", "\u{2014}");
    let s = s.replace(" % ", " \u{2014} ").replace("% ", "\u{2014} ");
    let s = render_brace_spans(&s);
    render_kw_spans(&s)
}

/// Replace {text} markers with `<span class="br">` spans (bold, бордовый).
fn render_brace_spans(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 32);
    let mut chars = s.char_indices().peekable();
    while let Some((_i, c)) = chars.next() {
        if c == '{' {
            out.push_str("<span class=\"br\">");
            for (_, c2) in chars.by_ref() {
                if c2 == '}' {
                    break;
                }
                out.push(c2);
            }
            out.push_str("</span>");
        } else {
            out.push(c);
        }
    }
    out
}

/// Replace «keyword» markers with `<em class="kw">` spans.
/// Named `render_kw_spans` because it does NOT use the `regex` crate.
fn render_kw_spans(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 32);
    let mut chars = s.char_indices().peekable();
    while let Some((_i, c)) = chars.next() {
        if c == '\u{AB}' {
            out.push_str("<em class=\"kw\">");
            for (_, c2) in chars.by_ref() {
                if c2 == '\u{BB}' {
                    break;
                }
                out.push(c2);
            }
            out.push_str("</em>");
        } else {
            out.push(c);
        }
    }
    out
}

fn table_exists(conn: &Connection, table: &str) -> bool {
    conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
        params![table],
        |r| r.get::<_, i64>(0),
    )
    .unwrap_or(0)
        > 0
}

pub fn generate_html(
    conn: &Connection,
    event_name: Option<&str>,
    language: Option<&str>,
) -> rusqlite::Result<String> {
    let lang_filter = language
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"))
        .map(str::to_ascii_lowercase);

    let event_filter_html = match (event_name, lang_filter.as_deref()) {
        (Some(ev), Some(lang)) => format!(
            "<div class=\"event-filter\">{}</div>\n",
            esc(&format!("Event: {ev} · {}", lang.to_ascii_uppercase()))
        ),
        (Some(ev), None) => format!(
            "<div class=\"event-filter\">{}</div>\n",
            esc(&format!("Event: {ev}"))
        ),
        (None, Some(lang)) => format!(
            "<div class=\"event-filter\">{}</div>\n",
            esc(&format!("Language: {}", lang.to_ascii_uppercase()))
        ),
        (None, None) => String::new(),
    };

    let has_connect_authors = table_exists(conn, "connect_authors");
    let source_expr = if has_connect_authors {
        "(SELECT GROUP_CONCAT(a.abbreviation, '/') FROM connect_authors ca JOIN authors a ON a.id = ca.\"AID\" WHERE ca.\"WID\" = w.id)"
    } else {
        "NULL"
    };

    // ── 1. Load all words in ONE query ────────────────────────────────────────
    let rows: Vec<WordRow> = if let Some(ev) = event_name {
        let sql = format!(
            "SELECT w.id, w.name, t.type, {source_expr}, CAST(w.year AS TEXT), w.rank, w.\"match\",
                    w.origin, w.origin_x, w.notes
             FROM words w
             LEFT JOIN types t ON t.id = w.type
             WHERE (w.event_start <= (SELECT event_id FROM events WHERE name = ?1))
               AND (w.event_end IS NULL OR w.event_end > (SELECT event_id FROM events WHERE name = ?1))
             ORDER BY LOWER(w.name)"
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows: Vec<WordRow> = stmt
            .query_map(params![ev], map_word_row)?
            .filter_map(std::result::Result::ok)
            .collect();
        rows
    } else {
        let sql = format!(
            "SELECT w.id, w.name, t.type, {source_expr}, CAST(w.year AS TEXT), w.rank, w.\"match\",
                    w.origin, w.origin_x, w.notes
             FROM words w
             LEFT JOIN types t ON t.id = w.type
             ORDER BY LOWER(w.name)"
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows: Vec<WordRow> = stmt
            .query_map([], map_word_row)?
            .filter_map(std::result::Result::ok)
            .collect();
        rows
    };

    if rows.is_empty() {
        return Ok(
            "<!DOCTYPE html><html lang=\"en\"><body><p>No words found.</p></body></html>"
                .to_string(),
        );
    }

    let ids: Vec<i64> = rows.iter().map(|w| w.id).collect();

    // ── 2. Bulk-load ALL definitions for these words (1 query) ───────────────
    let mut defs_map: HashMap<i64, Vec<DefRow>> = HashMap::with_capacity(ids.len());
    {
        let mut map_def_row = |r: &rusqlite::Row<'_>| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, Option<String>>(1)?,
                r.get::<_, Option<String>>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Option<String>>(4)?,
            ))
        };
        if let Some(ref lang) = lang_filter {
            let mut stmt = conn.prepare(
                "SELECT word_id,
                        NULLIF(COALESCE(CAST(slots AS TEXT), '') || COALESCE(grammar_code, ''), ''),
                        usage, body, case_tags
                 FROM definitions
                 WHERE LOWER(COALESCE(NULLIF(TRIM(language), ''), 'en')) = ?1
                 ORDER BY word_id, position",
            )?;
            let iter = stmt.query_map(params![lang], &mut map_def_row)?;
            for row in iter.filter_map(std::result::Result::ok) {
                defs_map
                    .entry(row.0)
                    .or_default()
                    .push((row.1, row.2, row.3, row.4));
            }
        } else {
            let mut stmt = conn.prepare(
                "SELECT word_id,
                        NULLIF(COALESCE(CAST(slots AS TEXT), '') || COALESCE(grammar_code, ''), ''),
                        usage, body, case_tags
                 FROM definitions
                 ORDER BY word_id, position",
            )?;
            let iter = stmt.query_map([], &mut map_def_row)?;
            for row in iter.filter_map(std::result::Result::ok) {
                defs_map
                    .entry(row.0)
                    .or_default()
                    .push((row.1, row.2, row.3, row.4));
            }
        }
    }

    // ── 3. Bulk-load ALL affixes for these words ─────────────────────────────
    let mut afx_map: HashMap<i64, Vec<String>> = HashMap::with_capacity(ids.len() / 4);
    if table_exists(conn, "connect_words") {
        let mut stmt = conn.prepare(
            "SELECT cw.parent_id, REPLACE(w.name, '-', '')
             FROM connect_words cw
             JOIN words w ON w.id = cw.child_id
             LEFT JOIN types t ON t.id = w.type
             WHERE t.type_x = 'Affix' OR w.name LIKE '%-' OR w.name LIKE '-%'
             ORDER BY cw.parent_id, w.id",
        )?;
        let iter = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for (wid, afx) in iter.filter_map(std::result::Result::ok) {
            let entry = afx_map.entry(wid).or_default();
            if !entry.contains(&afx) {
                entry.push(afx);
            }
        }
    }
    if table_exists(conn, "word_affixes") {
        let mut stmt =
            conn.prepare("SELECT word_id, affix FROM word_affixes ORDER BY word_id, id")?;
        let iter = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for (wid, afx) in iter.filter_map(std::result::Result::ok) {
            let cleaned = afx.replace('-', "");
            let entry = afx_map.entry(wid).or_default();
            if !entry.contains(&cleaned) {
                entry.push(cleaned);
            }
        }
    }

    // ── 4. Build "used in" map from connect_words and word_usage ─────────────
    let mut used_map: HashMap<i64, Vec<String>> = HashMap::new();
    if table_exists(conn, "connect_words") {
        let mut stmt = conn.prepare(
            "SELECT cw.parent_id, w.name
             FROM connect_words cw
             JOIN words w ON w.id = cw.child_id
             LEFT JOIN types t ON t.id = w.type
             WHERE t.\"group\" = 'Cpx' OR t.type IN ('2-Cpx', '3-Cpx', 'C-Cpx')
             ORDER BY cw.parent_id, LOWER(w.name)",
        )?;
        let iter = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for (wid, name) in iter.filter_map(std::result::Result::ok) {
            let entry = used_map.entry(wid).or_default();
            if !entry.contains(&name) {
                entry.push(name);
            }
        }
    }
    if table_exists(conn, "word_usage") {
        let mut stmt =
            conn.prepare("SELECT word_id, used_in_word FROM word_usage ORDER BY word_id")?;
        let iter = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for (wid, name) in iter.filter_map(std::result::Result::ok) {
            let entry = used_map.entry(wid).or_default();
            if !entry.contains(&name) {
                entry.push(name);
            }
        }
    }

    // ── 5. Build HTML string ──────────────────────────────────────────────────
    let letters: Vec<char> = rows
        .iter()
        .filter_map(|w| w.name.chars().next().map(|c| c.to_ascii_uppercase()))
        .collect::<std::collections::BTreeSet<_>>()
        .into_iter()
        .collect();

    let mut html = String::with_capacity(rows.len() * 400);

    let title = match event_name {
        Some(ev) => format!("LOD — {}", esc(ev)),
        None => "Loglan Online Dictionary".to_string(),
    };
    let mut alpha_links = String::with_capacity(letters.len() * 24);
    for c in &letters {
        let _ = writeln!(alpha_links, "<a href=\"#L{c}\">{c}</a>");
    }

    let empty_strs: Vec<String> = Vec::new();
    let empty_defs: Vec<DefRow> = Vec::new();
    let mut cur_letter = '\0';

    for w in &rows {
        let first = w
            .name
            .chars()
            .next()
            .map_or('?', |c| c.to_ascii_uppercase());
        if first != cur_letter {
            if cur_letter != '\0' {
                html.push_str("</div></div>\n");
            }
            cur_letter = first;
            let _ = write!(
                html,
                "<div class=\"letter-section\" id=\"L{first}\">\
                 \n<div class=\"letter-head\">{first}</div>\n<div>\n"
            );
        }

        let affixes = afx_map.get(&w.id).unwrap_or(&empty_strs);
        let used_in = used_map.get(&w.id).unwrap_or(&empty_strs);
        let defs = defs_map.get(&w.id).unwrap_or(&empty_defs);

        let _ = writeln!(
            html,
            "<div class=\"entry\" data-name=\"{}\">",
            esc(&w.name.to_lowercase())
        );
        let _ = write!(html, "<div class=\"entry-name\">{}", esc(&w.name));
        for a in affixes {
            let _ = write!(html, " <span class=\"affix\">{}</span>", esc(a));
        }
        html.push_str("</div>\n");

        // Meta line
        let mut meta: Vec<String> = Vec::new();
        if let Some(ref origin) = w.origin {
            let ox = w.origin_x.as_deref().unwrap_or("");
            let ox_part = if ox.is_empty() {
                String::new()
            } else {
                format!(" = {}", esc(ox))
            };
            meta.push(format!(
                "<span class=\"origin\">&lt;{}{}&gt;</span>",
                esc(origin),
                ox_part
            ));
        }
        if let Some(ref m) = w.match_ {
            meta.push(esc(m));
        }
        if let Some(ref t) = w.type_name {
            meta.push(esc(t));
        }
        if let Some(ref s) = w.source {
            meta.push(esc(s));
        }
        if let Some(ref y) = w.year {
            meta.push(esc(y));
        }
        if let Some(ref r) = w.rank {
            meta.push(esc(r));
        }
        if !meta.is_empty() {
            let _ = writeln!(html, "<div class=\"entry-meta\">{}</div>", meta.join(" · "));
        }

        // Notes
        if let Some(ref notes) = w.notes {
            let _ = writeln!(html, "<div class=\"entry-notes\">{}</div>", esc(notes));
        }

        // Definitions
        if !defs.is_empty() {
            html.push_str("<div class=\"defs\">\n");
            for (grammar, usage, body, tags) in defs {
                html.push_str("<div class=\"def\">");
                if let Some(u) = usage {
                    let u2 = u.replace('%', &esc(&w.name));
                    let _ = write!(html, "<span class=\"usage\">{} </span>", esc(&u2));
                }
                if let Some(g) = grammar {
                    let _ = write!(html, "<span class=\"grammar\">({})</span> ", esc(g));
                }
                html.push_str(&fmt_body(body));
                if let Some(t) = tags {
                    let _ = write!(html, " <span class=\"tags\">[{}]</span>", esc(t));
                }
                html.push_str("</div>\n");
            }
            html.push_str("</div>\n");
        }

        // Used in
        if !used_in.is_empty() {
            html.push_str("<div class=\"used-in\">Used in: ");
            for (i, u) in used_in.iter().enumerate() {
                if i > 0 {
                    html.push_str("; ");
                }
                let eu = esc(u);
                let je = esc(&u.to_lowercase());
                let _ = write!(
                    html,
                    "<a href=\"#\" onclick=\"\
                     var s=document.getElementById('lod-search');\
                     s['value']='{je}';\
                     doSearch('{je}');return false\">{eu}</a>"
                );
            }
            html.push_str("</div>\n");
        }

        html.push_str("</div>\n"); // .entry
    }

    if cur_letter != '\0' {
        html.push_str("</div></div>\n");
    }
    Ok(TEMPLATE
        .replace("{{TITLE}}", &title)
        .replace("{{EVENT_FILTER}}", &event_filter_html)
        .replace("{{ALPHA_LINKS}}", &alpha_links)
        .replace("{{ENTRIES}}", &html))
}

#[inline]
fn map_word_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<WordRow> {
    let raw_source: Option<String> = r.get(3)?;
    let raw_year: Option<String> = r.get(4)?;
    let raw_rank: Option<String> = r.get(5)?;
    let raw_notes: Option<String> = r.get(9)?;
    let (source, year, rank, notes) =
        crate::db::normalize_word_fields(raw_source.as_deref(), raw_year, raw_rank, raw_notes);
    Ok(WordRow {
        id: r.get(0)?,
        name: r.get(1)?,
        type_name: r.get(2)?,
        source,
        year,
        rank,
        match_: r.get(6)?,
        origin: r.get(7)?,
        origin_x: r.get(8)?,
        notes,
    })
}

/// Write the generated HTML directly to a file path.
/// Uses `std::fs::write` to bypass the Tauri FS plugin permission layer,
/// which is intentional — the path was chosen by the user via a save dialog.
pub fn write_html_to_file(
    conn: &Connection,
    path: &str,
    event_name: Option<&str>,
    language: Option<&str>,
) -> rusqlite::Result<()> {
    let html = generate_html(conn, event_name, language)?;
    std::fs::write(path, html.as_bytes())
        .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))
}
