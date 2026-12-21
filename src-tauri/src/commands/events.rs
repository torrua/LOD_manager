//! Event CRUD commands.

use super::{Db, Res, with_db};
use crate::audit;
use crate::db;
use crate::models::*;
use rusqlite::params;

#[tauri::command]
pub fn get_events(state: Db) -> Res<Vec<EventItem>> {
    with_db(&state, db::list_events)
}

#[tauri::command]
pub fn save_event(
    state: Db,
    id: Option<i64>,
    data: SaveEvent,
    actor: Option<String>,
) -> Res<EventItem> {
    let eid = with_db(&state, |conn| {
        audit::with_savepoint(conn, "save_event_sp", || {
            let before = if let Some(existing_id) = id {
                audit::snapshot_entity(conn, "event", existing_id)?
            } else {
                None
            };
            let eid = db::save_event(conn, id, &data)?;
            let after = audit::snapshot_entity(conn, "event", eid)?;
            let action = if id.is_some() { "update" } else { "create" };
            audit::record_change(
                conn,
                "event",
                eid,
                action,
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                after.as_deref(),
            )?;
            Ok(eid)
        })
    })?;
    with_db(&state, |conn| {
        conn.query_row(
            "SELECT id,name,date,annotation,suffix,definition FROM events WHERE id=?1",
            params![eid],
            |r| {
                Ok(EventItem {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    date: r.get(2)?,
                    annotation: r.get(3)?,
                    suffix: r.get(4)?,
                    notes: r.get(5)?,
                })
            },
        )
    })
}

#[tauri::command]
pub fn delete_event(state: Db, id: i64, actor: Option<String>) -> Res<i64> {
    with_db(&state, |conn| {
        audit::with_savepoint(conn, "delete_event_sp", || {
            let before = audit::snapshot_entity(conn, "event", id)?;
            db::delete_event(conn, id)?;
            audit::record_change(
                conn,
                "event",
                id,
                "delete",
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                None,
            )
        })
    })
}

#[tauri::command]
pub fn get_event_words(state: Db, event_id: i64) -> Res<(Vec<String>, Vec<String>)> {
    with_db(&state, |conn| db::get_event_words(conn, event_id))
}
