//! HTML and `SQLite` export commands.

use super::{Db, Res, with_db};
use crate::db;
use crate::export;

#[tauri::command]
pub fn export_html(state: Db, event_name: Option<String>, language: Option<String>) -> Res<String> {
    with_db(&state, |conn| {
        export::generate_html(conn, event_name.as_deref(), language.as_deref())
    })
}

#[tauri::command]
pub fn export_html_to_file(
    state: Db,
    path: String,
    event_name: Option<String>,
    language: Option<String>,
) -> Res<()> {
    with_db(&state, |conn| {
        export::write_html_to_file(conn, &path, event_name.as_deref(), language.as_deref())
    })
}

#[tauri::command]
pub fn get_definition_languages(state: Db) -> Res<Vec<String>> {
    with_db(&state, db::get_definition_languages)
}

#[tauri::command]
pub fn export_sqlite_to_file(state: Db, path: String, languages: Vec<String>) -> Res<usize> {
    let src_path = state.db_path.lock().map_err(super::err)?.clone();
    if !src_path.is_empty() {
        let src_canon = std::fs::canonicalize(&src_path).ok();
        let dest_canon = std::fs::canonicalize(&path).ok();
        if src_path == path || (src_canon.is_some() && src_canon == dest_canon) {
            return Err("Cannot overwrite the currently open database file".to_string());
        }
    }
    with_db(&state, |conn| {
        db::export_sqlite_by_languages(conn, &path, &languages)
    })
}
