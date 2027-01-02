//! Append-only audit log (`change_log`) and lossless JSON snapshot restore.
//!
//! Keeping undo snapshots and actor metadata in a dedicated `change_log` table
//! preserves 100% schema parity with `torrua/loglan_core` on all operational
//! tables (`words`, `definitions`, `events`, `types`, `authors`, `connect_*`).

use crate::db::{fts_update, table_exists};
use crate::models::{ChangeLogItem, RestoreResult};
use rusqlite::{Connection, OptionalExtension, params, types::Value};
use serde_json::{Map, Value as JsonValue};

/// Run a database mutation and its `change_log` write atomically inside a `SAVEPOINT`.
pub fn with_savepoint<T, F: FnOnce() -> rusqlite::Result<T>>(
    conn: &Connection,
    name: &str,
    f: F,
) -> rusqlite::Result<T> {
    conn.execute_batch(&format!("SAVEPOINT {name};"))?;
    match f() {
        Ok(val) => {
            conn.execute_batch(&format!("RELEASE {name};"))?;
            Ok(val)
        }
        Err(e) => {
            let _ = conn.execute_batch(&format!("ROLLBACK TO {name}; RELEASE {name};"));
            Err(e)
        }
    }
}

/// Ensure the `change_log` table and indexes exist (idempotent).
pub fn ensure_change_log(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS change_log (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            op_id       TEXT,
            entity_type TEXT NOT NULL,
            entity_id   INTEGER NOT NULL,
            action      TEXT NOT NULL,
            actor       TEXT NOT NULL,
            source      TEXT NOT NULL,
            created_at  TEXT NOT NULL,
            before_json TEXT,
            after_json  TEXT,
            reverted_by INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_change_log_entity ON change_log(entity_type, entity_id);
        CREATE INDEX IF NOT EXISTS idx_change_log_created ON change_log(created_at DESC);",
    )
}

fn normalize_actor(actor: Option<&str>) -> String {
    actor
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map_or_else(|| "local".to_string(), str::to_string)
}

fn sql_to_json(val: Value) -> JsonValue {
    match val {
        Value::Null => JsonValue::Null,
        Value::Integer(i) => JsonValue::from(i),
        Value::Real(f) => serde_json::Number::from_f64(f).map_or(JsonValue::Null, JsonValue::from),
        Value::Text(s) => JsonValue::from(s),
        Value::Blob(b) => JsonValue::from(
            b.iter()
                .map(|byte| JsonValue::from(i64::from(*byte)))
                .collect::<Vec<_>>(),
        ),
    }
}

fn json_to_sql(val: &JsonValue) -> Value {
    match val {
        JsonValue::Null => Value::Null,
        JsonValue::Bool(b) => Value::Integer(i64::from(*b)),
        JsonValue::Number(n) => {
            if let Some(i) = n.as_i64() {
                Value::Integer(i)
            } else if let Some(f) = n.as_f64() {
                Value::Real(f)
            } else {
                Value::Null
            }
        }
        JsonValue::String(s) => Value::Text(s.clone()),
        JsonValue::Array(_) | JsonValue::Object(_) => Value::Text(val.to_string()),
    }
}

fn query_row_map(
    conn: &Connection,
    sql: &str,
    bind: &[Value],
) -> rusqlite::Result<Option<JsonValue>> {
    let mut stmt = conn.prepare(sql)?;
    let cols: Vec<String> = stmt
        .column_names()
        .iter()
        .map(|s| (*s).to_string())
        .collect();
    let mut rows = stmt.query(rusqlite::params_from_iter(bind.iter()))?;
    if let Some(row) = rows.next()? {
        let mut map = Map::new();
        for (idx, name) in cols.iter().enumerate() {
            let v: Value = row.get(idx)?;
            map.insert(name.clone(), sql_to_json(v));
        }
        Ok(Some(JsonValue::Object(map)))
    } else {
        Ok(None)
    }
}

fn query_rows_map(
    conn: &Connection,
    sql: &str,
    bind: &[Value],
) -> rusqlite::Result<Vec<JsonValue>> {
    let mut stmt = conn.prepare(sql)?;
    let cols: Vec<String> = stmt
        .column_names()
        .iter()
        .map(|s| (*s).to_string())
        .collect();
    let mut rows = stmt.query(rusqlite::params_from_iter(bind.iter()))?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let mut map = Map::new();
        for (idx, name) in cols.iter().enumerate() {
            let v: Value = row.get(idx)?;
            map.insert(name.clone(), sql_to_json(v));
        }
        out.push(JsonValue::Object(map));
    }
    Ok(out)
}

fn insert_row_map(
    conn: &Connection,
    table: &str,
    obj: &Map<String, JsonValue>,
    or_ignore: bool,
) -> rusqlite::Result<()> {
    if obj.is_empty() {
        return Ok(());
    }
    let cols: Vec<String> = obj.keys().map(|k| format!("\"{k}\"")).collect();
    let placeholders: Vec<String> = (1..=obj.len()).map(|i| format!("?{i}")).collect();
    let verb = if or_ignore {
        "INSERT OR IGNORE"
    } else {
        "INSERT OR REPLACE"
    };
    let sql = format!(
        "{verb} INTO \"{table}\" ({}) VALUES ({})",
        cols.join(", "),
        placeholders.join(", ")
    );
    let values: Vec<Value> = obj.values().map(json_to_sql).collect();
    conn.execute(&sql, rusqlite::params_from_iter(values.iter()))?;
    Ok(())
}

/// Capture a lossless JSON snapshot of any supported dictionary entity.
pub fn snapshot_entity(
    conn: &Connection,
    entity_type: &str,
    entity_id: i64,
) -> rusqlite::Result<Option<String>> {
    let snap: Option<JsonValue> = match entity_type {
        "word" => {
            let Some(word) = query_row_map(
                conn,
                "SELECT * FROM words WHERE id = ?1",
                &[Value::Integer(entity_id)],
            )?
            else {
                return Ok(None);
            };
            let defs = query_rows_map(
                conn,
                "SELECT * FROM definitions WHERE word_id = ?1 ORDER BY position, id",
                &[Value::Integer(entity_id)],
            )?;
            let connect_words = if table_exists(conn, "connect_words") {
                query_rows_map(
                    conn,
                    "SELECT * FROM connect_words WHERE parent_id = ?1 OR child_id = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            let connect_authors = if table_exists(conn, "connect_authors") {
                query_rows_map(
                    conn,
                    "SELECT * FROM connect_authors WHERE \"WID\" = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            let connect_keys = if table_exists(conn, "connect_keys") {
                query_rows_map(
                    conn,
                    "SELECT * FROM connect_keys WHERE \"DID\" IN (SELECT id FROM definitions WHERE word_id = ?1)",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            let word_affixes = if table_exists(conn, "word_affixes") {
                query_rows_map(
                    conn,
                    "SELECT * FROM word_affixes WHERE word_id = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            let word_spellings = if table_exists(conn, "word_spellings") {
                query_rows_map(
                    conn,
                    "SELECT * FROM word_spellings WHERE word_id = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            let word_usage = if table_exists(conn, "word_usage") {
                query_rows_map(
                    conn,
                    "SELECT * FROM word_usage WHERE word_id = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            Some(serde_json::json!({
                "word": word,
                "definitions": defs,
                "connect_words": connect_words,
                "connect_authors": connect_authors,
                "connect_keys": connect_keys,
                "word_affixes": word_affixes,
                "word_spellings": word_spellings,
                "word_usage": word_usage,
            }))
        }
        "definition" => {
            let Some(def) = query_row_map(
                conn,
                "SELECT * FROM definitions WHERE id = ?1",
                &[Value::Integer(entity_id)],
            )?
            else {
                return Ok(None);
            };
            let connect_keys = if table_exists(conn, "connect_keys") {
                query_rows_map(
                    conn,
                    "SELECT * FROM connect_keys WHERE \"DID\" = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            Some(serde_json::json!({
                "definition": def,
                "connect_keys": connect_keys,
            }))
        }
        "event" => query_row_map(
            conn,
            "SELECT * FROM events WHERE id = ?1",
            &[Value::Integer(entity_id)],
        )?
        .map(|event| serde_json::json!({ "event": event })),
        "type" => query_row_map(
            conn,
            "SELECT * FROM types WHERE id = ?1",
            &[Value::Integer(entity_id)],
        )?
        .map(|typ| serde_json::json!({ "type": typ })),
        "author" => {
            let Some(author) = query_row_map(
                conn,
                "SELECT * FROM authors WHERE id = ?1",
                &[Value::Integer(entity_id)],
            )?
            else {
                return Ok(None);
            };
            let connect_authors = if table_exists(conn, "connect_authors") {
                query_rows_map(
                    conn,
                    "SELECT * FROM connect_authors WHERE \"AID\" = ?1",
                    &[Value::Integer(entity_id)],
                )?
            } else {
                Vec::new()
            };
            Some(serde_json::json!({
                "author": author,
                "connect_authors": connect_authors,
            }))
        }
        _ => None,
    };
    Ok(snap.map(|v| v.to_string()))
}

/// Append a record to `change_log` and return its row id.
#[allow(clippy::too_many_arguments)]
pub fn record_change(
    conn: &Connection,
    entity_type: &str,
    entity_id: i64,
    action: &str,
    actor: Option<&str>,
    source: &str,
    before_json: Option<&str>,
    after_json: Option<&str>,
) -> rusqlite::Result<i64> {
    ensure_change_log(conn)?;
    let actor_norm = normalize_actor(actor);
    conn.execute(
        "INSERT INTO change_log (op_id, entity_type, entity_id, action, actor, source, created_at, before_json, after_json)
         VALUES (lower(hex(randomblob(16))), ?1, ?2, ?3, ?4, ?5, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ?6, ?7)",
        params![entity_type, entity_id, action, actor_norm, source, before_json, after_json],
    )?;
    Ok(conn.last_insert_rowid())
}

fn row_to_change_log_item(r: &rusqlite::Row<'_>) -> rusqlite::Result<ChangeLogItem> {
    Ok(ChangeLogItem {
        id: r.get(0)?,
        op_id: r.get(1)?,
        entity_type: r.get(2)?,
        entity_id: r.get(3)?,
        action: r.get(4)?,
        actor: r.get(5)?,
        source: r.get(6)?,
        created_at: r.get(7)?,
        before_json: r.get(8)?,
        after_json: r.get(9)?,
        reverted_by: r.get(10)?,
    })
}

/// List recent entries from `change_log`, newest first.
pub fn list_changes(
    conn: &Connection,
    limit: i64,
    entity_type: Option<&str>,
) -> rusqlite::Result<Vec<ChangeLogItem>> {
    ensure_change_log(conn)?;
    let clamped = limit.clamp(1, 500);
    let mut items = Vec::new();
    let sql = if entity_type.is_some() {
        "SELECT id, op_id, entity_type, entity_id, action, actor, source, created_at, before_json, after_json, reverted_by
         FROM change_log WHERE entity_type = ?1 ORDER BY id DESC LIMIT ?2"
    } else {
        "SELECT id, op_id, entity_type, entity_id, action, actor, source, created_at, before_json, after_json, reverted_by
         FROM change_log ORDER BY id DESC LIMIT ?1"
    };
    let mut stmt = conn.prepare(sql)?;
    let rows = if let Some(et) = entity_type {
        stmt.query_map(params![et, clamped], row_to_change_log_item)?
    } else {
        stmt.query_map(params![clamped], row_to_change_log_item)?
    };
    for r in rows {
        items.push(r?);
    }
    Ok(items)
}

/// List all local (`source = 'desktop'`) entries with `id > after_id`, oldest first.
///
/// Unlike [`list_changes`], this has no 500-row cap so bulk local edits are never
/// silently dropped during sync.
pub fn list_pending_changes(
    conn: &Connection,
    after_id: i64,
) -> rusqlite::Result<Vec<ChangeLogItem>> {
    ensure_change_log(conn)?;
    let mut stmt = conn.prepare(
        "SELECT id, op_id, entity_type, entity_id, action, actor, source, created_at, before_json, after_json, reverted_by
         FROM change_log
         WHERE source = 'desktop' AND id > ?1
         ORDER BY id ASC",
    )?;
    let rows = stmt.query_map(params![after_id], row_to_change_log_item)?;
    let mut items = Vec::new();
    for r in rows {
        items.push(r?);
    }
    Ok(items)
}

fn custom_err(msg: impl Into<String>) -> rusqlite::Error {
    rusqlite::Error::SqliteFailure(
        rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_CONSTRAINT),
        Some(msg.into()),
    )
}

fn restore_array(
    conn: &Connection,
    table: &str,
    snap: &Map<String, JsonValue>,
    key: &str,
    or_ignore: bool,
) -> rusqlite::Result<()> {
    if !table_exists(conn, table) {
        return Ok(());
    }
    if let Some(arr) = snap.get(key).and_then(JsonValue::as_array) {
        for item in arr {
            if let Some(obj) = item.as_object() {
                insert_row_map(conn, table, obj, or_ignore)?;
            }
        }
    }
    Ok(())
}

struct ChangeRow {
    entity_type: String,
    entity_id: i64,
    action: String,
    before_raw: Option<String>,
    reverted_by: Option<i64>,
}

/// Restore a previous `delete` or `update` entry from `change_log`.
///
/// Reapplies `before_json` inside a savepoint, marks the original entry's
/// `reverted_by`, and appends a new `restore` entry (history stays immutable).
pub fn restore_change(
    conn: &Connection,
    change_id: i64,
    actor: Option<&str>,
    source: &str,
) -> rusqlite::Result<RestoreResult> {
    ensure_change_log(conn)?;
    let row: Option<ChangeRow> = conn
        .query_row(
            "SELECT entity_type, entity_id, action, before_json, reverted_by
             FROM change_log WHERE id = ?1",
            params![change_id],
            |r| {
                Ok(ChangeRow {
                    entity_type: r.get(0)?,
                    entity_id: r.get(1)?,
                    action: r.get(2)?,
                    before_raw: r.get(3)?,
                    reverted_by: r.get(4)?,
                })
            },
        )
        .optional()?;

    let Some(ChangeRow {
        entity_type,
        entity_id,
        action,
        before_raw,
        reverted_by,
    }) = row
    else {
        return Err(custom_err(format!(
            "Change log entry {change_id} not found"
        )));
    };
    if reverted_by.is_some() {
        return Err(custom_err(format!(
            "Change log entry {change_id} was already reverted"
        )));
    }
    if action != "delete" && action != "update" {
        return Err(custom_err(format!(
            "Cannot restore entry with action '{action}'"
        )));
    }
    let Some(before_str) = before_raw else {
        return Err(custom_err(format!(
            "Change log entry {change_id} has no snapshot"
        )));
    };
    let parsed: JsonValue = serde_json::from_str(&before_str)
        .map_err(|e| custom_err(format!("Invalid snapshot: {e}")))?;
    let Some(snap) = parsed.as_object() else {
        return Err(custom_err("Invalid snapshot format"));
    };

    let current_before = snapshot_entity(conn, &entity_type, entity_id)?;
    let mut restored_word_id: Option<i64> = None;

    conn.execute_batch("SAVEPOINT restore_change_sp;")?;
    let restore_res: rusqlite::Result<()> = (|| {
        match entity_type.as_str() {
            "word" => {
                if let Some(word_obj) = snap.get("word").and_then(JsonValue::as_object) {
                    insert_row_map(conn, "words", word_obj, false)?;
                }
                restore_array(conn, "definitions", snap, "definitions", false)?;
                restore_array(conn, "connect_words", snap, "connect_words", true)?;
                restore_array(conn, "connect_authors", snap, "connect_authors", true)?;
                restore_array(conn, "connect_keys", snap, "connect_keys", true)?;
                restore_array(conn, "word_affixes", snap, "word_affixes", true)?;
                restore_array(conn, "word_spellings", snap, "word_spellings", true)?;
                restore_array(conn, "word_usage", snap, "word_usage", true)?;
                if let Some(defs) = snap.get("definitions").and_then(JsonValue::as_array) {
                    for d in defs {
                        if let (Some(did), Some(body)) = (
                            d.get("id").and_then(JsonValue::as_i64),
                            d.get("body").and_then(JsonValue::as_str),
                        ) {
                            let _ = fts_update(conn, did, body);
                        }
                    }
                }
                restored_word_id = Some(entity_id);
            }
            "definition" => {
                if let Some(def_obj) = snap.get("definition").and_then(JsonValue::as_object) {
                    insert_row_map(conn, "definitions", def_obj, false)?;
                    restored_word_id = def_obj.get("word_id").and_then(JsonValue::as_i64);
                    if let (Some(did), Some(body)) = (
                        def_obj.get("id").and_then(JsonValue::as_i64),
                        def_obj.get("body").and_then(JsonValue::as_str),
                    ) {
                        let _ = fts_update(conn, did, body);
                    }
                }
                restore_array(conn, "connect_keys", snap, "connect_keys", true)?;
            }
            "event" => {
                if let Some(ev_obj) = snap.get("event").and_then(JsonValue::as_object) {
                    insert_row_map(conn, "events", ev_obj, false)?;
                }
            }
            "type" => {
                if let Some(t_obj) = snap.get("type").and_then(JsonValue::as_object) {
                    insert_row_map(conn, "types", t_obj, false)?;
                }
            }
            "author" => {
                if let Some(a_obj) = snap.get("author").and_then(JsonValue::as_object) {
                    insert_row_map(conn, "authors", a_obj, false)?;
                }
                restore_array(conn, "connect_authors", snap, "connect_authors", true)?;
            }
            other => {
                return Err(custom_err(format!("Unsupported entity type: {other}")));
            }
        }
        Ok(())
    })();

    if let Err(e) = restore_res {
        let _ = conn.execute_batch("ROLLBACK TO restore_change_sp; RELEASE restore_change_sp;");
        return Err(e);
    }
    conn.execute_batch("RELEASE restore_change_sp;")?;

    let after_json = snapshot_entity(conn, &entity_type, entity_id)?;
    let restore_change_id = record_change(
        conn,
        &entity_type,
        entity_id,
        "restore",
        actor,
        source,
        current_before.as_deref(),
        after_json.as_deref(),
    )?;
    conn.execute(
        "UPDATE change_log SET reverted_by = ?1 WHERE id = ?2",
        params![restore_change_id, change_id],
    )?;

    Ok(RestoreResult {
        entity_type,
        entity_id,
        word_id: restored_word_id,
        restore_change_id,
    })
}

/// Apply a single remote `change_log` entry locally (idempotent by `op_id`).
///
/// Returns `Ok(true)` if applied, or `Ok(false)` if skipped as already present.
pub fn apply_remote_change(
    conn: &Connection,
    change: &crate::models::RemoteChangeInput,
) -> rusqlite::Result<bool> {
    ensure_change_log(conn)?;
    if let Some(op_id) = change.op_id.as_deref().filter(|s| !s.is_empty()) {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM change_log WHERE op_id = ?1",
                params![op_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if exists > 0 {
            return Ok(false);
        }
    }

    with_savepoint(conn, "apply_remote_sp", || {
        match change.action.as_str() {
            "delete" => match change.entity_type.as_str() {
                "word" => crate::db::delete_word(conn, change.entity_id)?,
                "definition" => {
                    crate::db::delete_definition(conn, change.entity_id)?;
                    let _ = fts_update(conn, change.entity_id, "");
                }
                "event" => crate::db::delete_event(conn, change.entity_id)?,
                "type" => crate::db::delete_type(conn, change.entity_id)?,
                "author" => crate::db::delete_author(conn, change.entity_id)?,
                _ => {}
            },
            "create" | "update" | "restore" => {
                if let Some(after_str) = change.after_json.as_deref()
                    && let Ok(parsed) = serde_json::from_str::<JsonValue>(after_str)
                    && let Some(snap) = parsed.as_object()
                {
                    match change.entity_type.as_str() {
                        "word" => {
                            if let Some(word_obj) = snap.get("word").and_then(JsonValue::as_object)
                            {
                                insert_row_map(conn, "words", word_obj, false)?;
                            }
                            restore_array(conn, "definitions", snap, "definitions", false)?;
                            restore_array(conn, "connect_words", snap, "connect_words", true)?;
                            restore_array(conn, "connect_authors", snap, "connect_authors", true)?;
                            restore_array(conn, "connect_keys", snap, "connect_keys", true)?;
                            if let Some(defs) =
                                snap.get("definitions").and_then(JsonValue::as_array)
                            {
                                for d in defs {
                                    if let (Some(did), Some(body)) = (
                                        d.get("id").and_then(JsonValue::as_i64),
                                        d.get("body").and_then(JsonValue::as_str),
                                    ) {
                                        let _ = fts_update(conn, did, body);
                                    }
                                }
                            }
                        }
                        "definition" => {
                            if let Some(def_obj) =
                                snap.get("definition").and_then(JsonValue::as_object)
                            {
                                insert_row_map(conn, "definitions", def_obj, false)?;
                                if let (Some(did), Some(body)) = (
                                    def_obj.get("id").and_then(JsonValue::as_i64),
                                    def_obj.get("body").and_then(JsonValue::as_str),
                                ) {
                                    let _ = fts_update(conn, did, body);
                                }
                            }
                            restore_array(conn, "connect_keys", snap, "connect_keys", true)?;
                        }
                        "event" => {
                            if let Some(ev_obj) = snap.get("event").and_then(JsonValue::as_object) {
                                insert_row_map(conn, "events", ev_obj, false)?;
                            }
                        }
                        "type" => {
                            if let Some(t_obj) = snap.get("type").and_then(JsonValue::as_object) {
                                insert_row_map(conn, "types", t_obj, false)?;
                            }
                        }
                        "author" => {
                            if let Some(a_obj) = snap.get("author").and_then(JsonValue::as_object) {
                                insert_row_map(conn, "authors", a_obj, false)?;
                            }
                            restore_array(conn, "connect_authors", snap, "connect_authors", true)?;
                        }
                        _ => {}
                    }
                }
            }
            _ => {}
        }

        let op_id_val = change
            .op_id
            .as_deref()
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        conn.execute(
            "INSERT INTO change_log (op_id, entity_type, entity_id, action, actor, source, created_at, before_json, after_json)
             VALUES (COALESCE(?1, lower(hex(randomblob(16)))), ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                op_id_val,
                change.entity_type,
                change.entity_id,
                change.action,
                change.actor,
                change.source,
                change.created_at,
                change.before_json,
                change.after_json,
            ],
        )?;
        Ok(true)
    })
}

/// Remap a locally-created entity ID to the canonical server ID returned by `sync/push`.
pub fn remap_local_id(
    conn: &Connection,
    entity_type: &str,
    local_id: i64,
    server_id: i64,
) -> rusqlite::Result<()> {
    if local_id == server_id {
        return Ok(());
    }
    ensure_change_log(conn)?;
    let target_table = match entity_type {
        "word" => Some("words"),
        "definition" => Some("definitions"),
        "event" => Some("events"),
        "type" => Some("types"),
        "author" => Some("authors"),
        _ => None,
    };
    if let Some(table) = target_table {
        let occupied: bool = conn
            .query_row(
                &format!("SELECT EXISTS(SELECT 1 FROM {table} WHERE id = ?1)"),
                params![server_id],
                |r| r.get(0),
            )
            .unwrap_or(false);
        if occupied {
            return Err(rusqlite::Error::ToSqlConversionFailure(Box::new(
                std::io::Error::new(
                    std::io::ErrorKind::AlreadyExists,
                    format!(
                        "Cannot remap {entity_type} id {local_id} -> {server_id}: target id already exists in {table}"
                    ),
                ),
            )));
        }
    }
    // SQLite ignores PRAGMA foreign_keys inside an active transaction, so toggle outside.
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;
    let res = with_savepoint(conn, "remap_id_sp", || {
        match entity_type {
            "word" => {
                conn.execute(
                    "UPDATE words SET id = ?1 WHERE id = ?2",
                    params![server_id, local_id],
                )?;
                conn.execute(
                    "UPDATE definitions SET word_id = ?1 WHERE word_id = ?2",
                    params![server_id, local_id],
                )?;
                if table_exists(conn, "connect_words") {
                    conn.execute(
                        "UPDATE connect_words SET parent_id = ?1 WHERE parent_id = ?2",
                        params![server_id, local_id],
                    )?;
                    conn.execute(
                        "UPDATE connect_words SET child_id = ?1 WHERE child_id = ?2",
                        params![server_id, local_id],
                    )?;
                }
                if table_exists(conn, "connect_authors") {
                    conn.execute(
                        "UPDATE connect_authors SET \"WID\" = ?1 WHERE \"WID\" = ?2",
                        params![server_id, local_id],
                    )?;
                }
            }
            "definition" => {
                conn.execute(
                    "UPDATE definitions SET id = ?1 WHERE id = ?2",
                    params![server_id, local_id],
                )?;
                if table_exists(conn, "connect_keys") {
                    conn.execute(
                        "UPDATE connect_keys SET \"DID\" = ?1 WHERE \"DID\" = ?2",
                        params![server_id, local_id],
                    )?;
                }
            }
            "event" => {
                conn.execute(
                    "UPDATE events SET id = ?1 WHERE id = ?2",
                    params![server_id, local_id],
                )?;
            }
            "type" => {
                conn.execute(
                    "UPDATE types SET id = ?1 WHERE id = ?2",
                    params![server_id, local_id],
                )?;
                conn.execute(
                    "UPDATE words SET type = ?1 WHERE type = ?2",
                    params![server_id, local_id],
                )?;
            }
            "author" => {
                conn.execute(
                    "UPDATE authors SET id = ?1 WHERE id = ?2",
                    params![server_id, local_id],
                )?;
                if table_exists(conn, "connect_authors") {
                    conn.execute(
                        "UPDATE connect_authors SET \"AID\" = ?1 WHERE \"AID\" = ?2",
                        params![server_id, local_id],
                    )?;
                }
            }
            _ => {}
        }
        conn.execute(
            "UPDATE change_log SET entity_id = ?1 WHERE entity_type = ?2 AND entity_id = ?3",
            params![server_id, entity_type, local_id],
        )?;
        Ok(())
    });
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    res
}
