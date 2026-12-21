//! Audit log (`change_log`) and undo/restore commands.

use super::{Db, Res, with_db};
use crate::audit;
use crate::models::{ChangeLogItem, RemoteChangeInput, RestoreResult};

#[tauri::command]
pub fn list_changes(
    state: Db,
    limit: Option<i64>,
    entity_type: Option<String>,
) -> Res<Vec<ChangeLogItem>> {
    with_db(&state, |conn| {
        audit::list_changes(conn, limit.unwrap_or(50), entity_type.as_deref())
    })
}

#[tauri::command]
pub fn list_pending_changes(state: Db, after_id: Option<i64>) -> Res<Vec<ChangeLogItem>> {
    with_db(&state, |conn| {
        audit::list_pending_changes(conn, after_id.unwrap_or(0))
    })
}

#[tauri::command]
pub fn restore_change(state: Db, change_id: i64, actor: Option<String>) -> Res<RestoreResult> {
    with_db(&state, |conn| {
        audit::restore_change(conn, change_id, actor.as_deref(), "desktop")
    })
}

#[tauri::command]
pub fn apply_remote_changes(state: Db, changes: Vec<RemoteChangeInput>) -> Res<usize> {
    with_db(&state, |conn| {
        let mut applied = 0usize;
        for ch in &changes {
            if audit::apply_remote_change(conn, ch)? {
                applied += 1;
            }
        }
        Ok(applied)
    })
}

#[tauri::command]
pub fn remap_local_id(state: Db, entity_type: String, local_id: i64, server_id: i64) -> Res<()> {
    with_db(&state, |conn| {
        audit::remap_local_id(conn, &entity_type, local_id, server_id)
    })
}
