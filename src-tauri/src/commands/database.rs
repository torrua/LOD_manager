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

/// Validate that `path` is a readable `SQLite` snapshot containing the core `LOD` tables.
pub fn validate_sqlite_snapshot(path: &std::path::Path) -> rusqlite::Result<i64> {
    let conn = Connection::open_with_flags(
        path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    let _def_count: i64 = conn.query_row("SELECT COUNT(*) FROM definitions", [], |r| r.get(0))?;
    conn.query_row("SELECT COUNT(*) FROM words", [], |r| r.get(0))
}

fn replace_file_atomic(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    if std::fs::rename(src, dst).is_ok() {
        return Ok(());
    }
    std::fs::copy(src, dst)?;
    std::fs::remove_file(src)?;
    Ok(())
}

/// Atomically replace the currently opened database with a downloaded `SQLite` snapshot.
///
/// Steps:
/// 1. Write `bytes` to `<db_path>.tmp` and validate it is a readable `LOD` `SQLite` DB.
/// 2. Close the active connection so file locks are released on Windows.
/// 3. Backup the existing database to `<db_path>.bak`, remove old `-wal`/`-shm` sidecars,
///    and move `<db_path>.tmp` into place.
/// 4. Reopen via `open_database` (which runs schema/FTS/index checks and rebuilds `FTS5` in the background).
///    If reopening fails, restore `<db_path>` from `<db_path>.bak`.
#[tauri::command]
pub fn replace_database_from_bytes(
    state: Db,
    app: tauri::AppHandle,
    bytes: Vec<u8>,
) -> Res<AppInfo> {
    let path = state.db_path.lock().map_err(err)?.clone();
    if path.is_empty() {
        return Err("No database is currently open".to_string());
    }
    if bytes.is_empty() {
        return Err("Downloaded database snapshot is empty".to_string());
    }

    let db_file = std::path::PathBuf::from(&path);
    let tmp_path = std::path::PathBuf::from(format!("{path}.tmp"));
    let bak_path = std::path::PathBuf::from(format!("{path}.bak"));
    let wal_path = std::path::PathBuf::from(format!("{path}-wal"));
    let shm_path = std::path::PathBuf::from(format!("{path}-shm"));

    if let Err(e) = std::fs::write(&tmp_path, &bytes) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err(e));
    }

    if let Err(e) = validate_sqlite_snapshot(&tmp_path) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!("Invalid SQLite snapshot: {e}"));
    }

    // Drop the active connection before modifying files on disk (critical on Windows).
    *state.db.lock().map_err(err)? = None;

    let had_backup = if db_file.exists() {
        if let Err(e) = std::fs::copy(&db_file, &bak_path) {
            let _ = std::fs::remove_file(&tmp_path);
            let _ = open_database(state, app, path);
            return Err(format!("Failed to backup current database: {e}"));
        }
        true
    } else {
        false
    };

    let _ = std::fs::remove_file(&wal_path);
    let _ = std::fs::remove_file(&shm_path);

    if let Err(e) = replace_file_atomic(&tmp_path, &db_file) {
        let _ = std::fs::remove_file(&tmp_path);
        if had_backup {
            let _ = std::fs::copy(&bak_path, &db_file);
        }
        let _ = open_database(state, app, path);
        return Err(format!("Failed to replace database file: {e}"));
    }

    match open_database(state.clone(), app.clone(), path.clone()) {
        Ok(info) => {
            let _ = std::fs::remove_file(&bak_path);
            Ok(info)
        }
        Err(open_err) => {
            if had_backup {
                let _ = std::fs::copy(&bak_path, &db_file);
                let _ = std::fs::remove_file(&wal_path);
                let _ = std::fs::remove_file(&shm_path);
                let _ = open_database(state, app, path);
            }
            Err(format!(
                "Failed to open downloaded snapshot (restored backup): {open_err}"
            ))
        }
    }
}
