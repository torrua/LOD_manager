//! Type CRUD commands.

use super::{Db, Res, with_db};
use crate::audit;
use crate::db;
use crate::models::*;

#[tauri::command]
pub fn get_types(state: Db) -> Res<Vec<TypeItem>> {
    with_db(&state, db::list_types)
}

#[tauri::command]
pub fn save_type(
    state: Db,
    id: Option<i64>,
    data: SaveType,
    actor: Option<String>,
) -> Res<Vec<TypeItem>> {
    with_db(&state, |conn| {
        audit::with_savepoint(conn, "save_type_sp", || {
            let before = if let Some(existing_id) = id {
                audit::snapshot_entity(conn, "type", existing_id)?
            } else {
                None
            };
            let tid = db::save_type(conn, id, &data)?;
            let after = audit::snapshot_entity(conn, "type", tid)?;
            let action = if id.is_some() { "update" } else { "create" };
            audit::record_change(
                conn,
                "type",
                tid,
                action,
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                after.as_deref(),
            )?;
            Ok(())
        })
    })?;
    with_db(&state, db::list_types)
}

#[tauri::command]
pub fn delete_type(state: Db, id: i64, actor: Option<String>) -> Res<DeleteTypesResult> {
    let change_id = with_db(&state, |conn| {
        audit::with_savepoint(conn, "delete_type_sp", || {
            let before = audit::snapshot_entity(conn, "type", id)?;
            db::delete_type(conn, id)?;
            audit::record_change(
                conn,
                "type",
                id,
                "delete",
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                None,
            )
        })
    })?;
    let types = with_db(&state, db::list_types)?;
    Ok(DeleteTypesResult { types, change_id })
}
