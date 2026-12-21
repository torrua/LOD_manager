//! Author CRUD commands.

use super::{Db, Res, with_db};
use crate::audit;
use crate::db;
use crate::models::*;

#[tauri::command]
pub fn get_authors(state: Db) -> Res<Vec<AuthorItem>> {
    with_db(&state, db::list_authors)
}

#[tauri::command]
pub fn save_author(
    state: Db,
    id: Option<i64>,
    data: SaveAuthor,
    actor: Option<String>,
) -> Res<Vec<AuthorItem>> {
    with_db(&state, |conn| {
        audit::with_savepoint(conn, "save_author_sp", || {
            let before = if let Some(existing_id) = id {
                audit::snapshot_entity(conn, "author", existing_id)?
            } else {
                None
            };
            let aid = db::save_author(conn, id, &data)?;
            let after = audit::snapshot_entity(conn, "author", aid)?;
            let action = if id.is_some() { "update" } else { "create" };
            audit::record_change(
                conn,
                "author",
                aid,
                action,
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                after.as_deref(),
            )?;
            Ok(())
        })
    })?;
    with_db(&state, db::list_authors)
}

#[tauri::command]
pub fn delete_author(state: Db, id: i64, actor: Option<String>) -> Res<DeleteAuthorsResult> {
    let change_id = with_db(&state, |conn| {
        audit::with_savepoint(conn, "delete_author_sp", || {
            let before = audit::snapshot_entity(conn, "author", id)?;
            db::delete_author(conn, id)?;
            audit::record_change(
                conn,
                "author",
                id,
                "delete",
                actor.as_deref(),
                "desktop",
                before.as_deref(),
                None,
            )
        })
    })?;
    let authors = with_db(&state, db::list_authors)?;
    Ok(DeleteAuthorsResult { authors, change_id })
}
