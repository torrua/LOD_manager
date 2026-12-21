//! Word and definition CRUD commands.

use super::{Db, Res, with_db};
use crate::audit;
use crate::db;
use crate::models::*;

#[tauri::command]
pub fn get_words(
    state: Db,
    q: String,
    type_filter: String,
    event_id: Option<i64>,
) -> Res<Vec<WordListItem>> {
    with_db(&state, |conn| {
        db::list_words(conn, &q, &type_filter, event_id)
    })
}

#[tauri::command]
pub fn get_word(state: Db, id: i64) -> Res<WordDetail> {
    with_db(&state, |conn| db::get_word(conn, id))
}

#[tauri::command]
pub fn save_word(
    state: Db,
    id: Option<i64>,
    data: SaveWord,
    actor: Option<String>,
) -> Res<WordDetail> {
    let wid = with_db(&state, |conn| {
        audit::with_savepoint(conn, "save_word_sp", || {
            let before = if let Some(existing_id) = id {
                audit::snapshot_entity(conn, "word", existing_id)?
            } else {
                None
            };
            let wid = db::save_word(conn, id, &data)?;
            let after = audit::snapshot_entity(conn, "word", wid)?;
            let action = if id.is_some() { "update" } else { "create" };
            audit::record_change(
                conn,
                "word",
                wid,
                action,
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                after.as_deref(),
            )?;
            Ok(wid)
        })
    })?;
    with_db(&state, |conn| db::get_word(conn, wid))
}

#[tauri::command]
pub fn delete_word(state: Db, id: i64, actor: Option<String>) -> Res<i64> {
    with_db(&state, |conn| {
        audit::with_savepoint(conn, "delete_word_sp", || {
            let before = audit::snapshot_entity(conn, "word", id)?;
            db::delete_word(conn, id)?;
            audit::record_change(
                conn,
                "word",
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
pub fn save_definition(
    state: Db,
    id: Option<i64>,
    word_id: i64,
    data: SaveDefinition,
    actor: Option<String>,
) -> Res<WordDetail> {
    with_db(&state, |conn| {
        audit::with_savepoint(conn, "save_def_sp", || {
            let before = if let Some(def_id) = id {
                audit::snapshot_entity(conn, "definition", def_id)?
            } else {
                None
            };
            let did = db::save_definition(conn, id, word_id, &data)?;
            db::fts_update(conn, did, &data.body).ok();
            let after = audit::snapshot_entity(conn, "definition", did)?;
            let action = if id.is_some() { "update" } else { "create" };
            audit::record_change(
                conn,
                "definition",
                did,
                action,
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                after.as_deref(),
            )?;
            Ok(())
        })
    })?;
    with_db(&state, |conn| db::get_word(conn, word_id))
}

#[tauri::command]
pub fn delete_definition(
    state: Db,
    id: i64,
    word_id: i64,
    actor: Option<String>,
) -> Res<DeleteDefResult> {
    let change_id = with_db(&state, |conn| {
        audit::with_savepoint(conn, "delete_def_sp", || {
            let before = audit::snapshot_entity(conn, "definition", id)?;
            db::delete_definition(conn, id)?;
            let _ = db::fts_update(conn, id, "");
            audit::record_change(
                conn,
                "definition",
                id,
                "delete",
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                None,
            )
        })
    })?;
    let word = with_db(&state, |conn| db::get_word(conn, word_id))?;
    Ok(DeleteDefResult { word, change_id })
}
