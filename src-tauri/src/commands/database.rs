//! Database management commands: open, create, stats, default path.

use super::{Db, Res, err, with_db};
use crate::db;
use crate::models::*;
use rusqlite::Connection;
use tauri::{Emitter, Manager};

#[tauri::command]
pub fn open_database(state: Db, app: tauri::AppHandle, path: String) -> Res<AppInfo> {
    let conn = Connection::open(&path).map_err(err)?;
    conn.execute_batch(
        "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-8000;",
    )
    .map_err(err)?;
    db::init_schema(&conn).map_err(err)?;
    db::init_fts(&conn).map_err(err)?;
    db::add_missing_indexes(&conn).map_err(err)?;
    let mut info = db::get_stats(&conn).map_err(err)?;
    info.db_path.clone_from(&path);
    let needs_fts = info.definition_count > 0 && !db::fts_is_ready(&conn);
    *state.db.lock().map_err(err)? = Some(conn);
    (*state.db_path.lock().map_err(err)?).clone_from(&path);

    if needs_fts {
        std::thread::spawn(move || {
            if let Ok(bg_conn) = Connection::open(&path) {
                let _ = bg_conn.execute_batch(
                    "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA temp_store=MEMORY; PRAGMA busy_timeout=5000;",
                );
                if db::rebuild_fts(&bg_conn).is_ok() {
                    let _ = app.emit("fts-ready", ());
                }
            }
        });
    }
    Ok(info)
}

#[tauri::command]
pub fn create_database(state: Db, app: tauri::AppHandle, path: String) -> Res<AppInfo> {
    let _ = std::fs::remove_file(&path);
    let _ = std::fs::remove_file(format!("{path}-wal"));
    let _ = std::fs::remove_file(format!("{path}-shm"));
    open_database(state, app, path)
}

#[tauri::command]
pub fn get_db_stats(state: Db) -> Res<DbStats> {
    let path = state.db_path.lock().map_err(err)?.clone();
    with_db(&state, |conn| {
        let mut s = db::get_db_stats(conn)?;
        s.db_path = path;
        Ok(s)
    })
}

#[tauri::command]
pub fn get_default_db_path(app: tauri::AppHandle) -> Res<String> {
    let dir = app.path().app_data_dir().map_err(err)?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    Ok(dir.join("lod.db").to_string_lossy().into_owned())
}
