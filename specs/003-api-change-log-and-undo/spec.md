# Specification: `change_log` Audit Log, Trash & Undo API Contract (`loglan_api`)

**Feature Branch**: `003-api-change-log-and-undo`
**Created**: 2026-12-21
**Status**: Implemented (`loglan_api` `fe30002` & `LOD Manager`)
**Companion Client Implementation**: `LOD Manager` v1.11.x (`src-tauri/src/audit.rs`, `src/lib/components/ToolsDrawer.svelte`)

---

## 1. Goal

Mirror the append-only `change_log` audit/undo mechanism already implemented in `LOD Manager` (desktop SQLite) inside `loglan_api`, while keeping 100% schema parity on all canonical `torrua/loglan_core` operational tables (`words`, `definitions`, `events`, `types`, `authors`, `connect_words`, `connect_authors`, `connect_keys`).

Requirements:

1. Every `POST` / `PUT` / `PATCH` / `DELETE` operation on `word`, `definition`, `event`, `type`, `author` atomically records a row in `change_log` with lossless `before_json` / `after_json` snapshots.
2. **`actor` is derived strictly on the server** from the authenticated Bearer token / user account (never trust a client-supplied `actor` header or body field).
3. Deletes return `change_id` so the client can immediately show an **Undo** button.
4. `GET /changes` exposes history & trash (`action='delete' AND reverted_by IS NULL`).
5. `POST /changes/{id}/restore` reverts a `delete` or `update` entry inside a single DB transaction, marks `reverted_by`, and appends a new `restore` entry (history is immutable).

---

## 2. Database Schema (`change_log`)

Create a separate service table (do **not** add `deleted_at` columns to `loglan_core` tables):

### SQLite / PostgreSQL DDL

```sql
CREATE TABLE IF NOT EXISTS change_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT, -- PostgreSQL: BIGSERIAL PRIMARY KEY
    op_id       TEXT,                              -- 32-char lowercase hex / UUID for future sync deduplication
    entity_type TEXT NOT NULL,                     -- 'word' | 'definition' | 'event' | 'type' | 'author'
    entity_id   INTEGER NOT NULL,
    action      TEXT NOT NULL,                     -- 'create' | 'update' | 'delete' | 'restore'
    actor       TEXT NOT NULL,                     -- authenticated username/token label (fallback: 'api')
    source      TEXT NOT NULL,                     -- 'api' | 'web' | 'bot'
    created_at  TEXT NOT NULL,                     -- ISO-8601 UTC, e.g. '2026-12-21T09:15:00Z'
    before_json TEXT,                              -- JSON snapshot before mutation (NULL for 'create')
    after_json  TEXT,                              -- JSON snapshot after mutation (NULL for 'delete')
    reverted_by INTEGER                            -- id of the 'restore' record that reverted this entry
);

CREATE INDEX IF NOT EXISTS idx_change_log_entity  ON change_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_change_log_created ON change_log(created_at DESC);
```

### Snapshot Format (`before_json` / `after_json`)

Exact raw column maps so restoration preserves `id`, `slots`, `grammar_code`, `event_start`, `event_end`, `id_old`, `TID_old`, `notes`, and M2M links without loss:

- **`word`**:
  ```json
  {
    "word": { "id": 1, "name": "satci", "...": "..." },
    "definitions": [{ "id": 10, "word_id": 1, "position": 0, "...": "..." }],
    "connect_words": [{ "parent_id": 1, "child_id": 2 }],
    "connect_authors": [{ "AID": 1, "WID": 1 }],
    "connect_keys": [{ "KID": 5, "DID": 10 }]
  }
  ```
- **`definition`**:
  ```json
  {
    "definition": { "id": 10, "word_id": 1, "position": 0, "...": "..." },
    "connect_keys": [{ "KID": 5, "DID": 10 }]
  }
  ```
- **`event`**: `{ "event": { "id": 1, "event_id": 1, "name": "...", "...": "..." } }`
- **`type`**: `{ "type": { "id": 1, "type": "C-Prim", "...": "..." } }`
- **`author`**:
  ```json
  {
    "author": { "id": 1, "abbreviation": "JCB", "...": "..." },
    "connect_authors": [{ "AID": 1, "WID": 1 }]
  }
  ```

---

## 3. Authentication & `actor` Attribution

- Read-only requests (`GET /words`, etc.) remain unaffected.
- **`GET /changes`**: requires admin/editor Bearer token (`401 Unauthorized` if missing/invalid).
- **`POST /changes/{id}/restore`**: requires admin/editor Bearer token (`401` / `403`).
- All mutating endpoints (`create`/`update`/`delete`) resolve `actor` from the server-side token registry (e.g. token → label/username). Ignore any `actor` field sent by the client.
- Record `source = "api"` (or `"web"` if distinguished by route/client config).

---

## 4. API Endpoints Contract

### 4.1. `GET /changes`

Query parameters:

- `limit` (optional integer, default `50`, clamped to `1..500`)
- `entity_type` (optional string: `word` | `definition` | `event` | `type` | `author`)
- `action` (optional string: `create` | `update` | `delete` | `restore`)
- `only_unreverted` (optional boolean, default `false` — useful for Trash: `action=delete&only_unreverted=true`)

Response `200 OK` (newest first, `ORDER BY id DESC`):

```json
[
  {
    "id": 42,
    "op_id": "a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "entity_type": "word",
    "entity_id": 123,
    "action": "delete",
    "actor": "torrua",
    "source": "api",
    "created_at": "2026-12-21T09:15:00Z",
    "before_json": "{\"word\":{...},\"definitions\":[...]}",
    "after_json": null,
    "reverted_by": null
  }
]
```

> Exact field names match `ChangeLogItem` in `LOD Manager` (`src/types.ts`).

### 4.2. `POST /changes/{id}/restore`

Behavior (single database transaction / savepoint):

1. Look up `change_log` row by `id`. If not found → `404 Not Found`.
2. If `reverted_by IS NOT NULL` → `409 Conflict` (`"Change log entry was already reverted"`).
3. If `action` is not `"delete"` or `"update"` → `400 Bad Request` (`"Cannot restore entry with action '...'"`).
4. If `before_json` is `NULL` or invalid JSON → `400 Bad Request`.
5. Capture current state of `(entity_type, entity_id)` as `current_before`.
6. Restore `before_json`:
   - Re-insert rows preserving original primary keys (`INSERT OR REPLACE` / `ON CONFLICT (id) DO UPDATE`).
   - Restore M2M rows (`INSERT OR IGNORE` / `ON CONFLICT DO NOTHING`).
   - Update FTS5 / search index for restored definitions.
7. Insert a new `change_log` row with `action = "restore"`, `actor = <token_actor>`, `source = "api"`, `before_json = current_before`, `after_json = snapshot(entity)`.
8. Set `UPDATE change_log SET reverted_by = <restore_change_id> WHERE id = <id>`.
9. Commit atomically.

Response `200 OK`:

```json
{
  "entity_type": "word",
  "entity_id": 123,
  "word_id": 123,
  "restore_change_id": 43
}
```

> For `definition`, `word_id` is the parent word's `id`. For `event`, `type`, `author`, `word_id` is `null`. Exact field names match `RestoreResult` in `LOD Manager` (`src/types.ts`).

### 4.3. Existing Write & Delete Endpoints

- On **create**: record `action="create"`, `before_json=null`, `after_json=snapshot(entity)`.
- On **update**: record `action="update"`, `before_json=snapshot(before)`, `after_json=snapshot(after)`.
- On **delete**: record `action="delete"`, `before_json=snapshot(before)`, `after_json=null`, and return `change_id` in the response:
  - `DELETE /words/{id}` → `{ "change_id": 42 }`
  - `DELETE /events/{id}` → `{ "change_id": 42 }`
  - `DELETE /definitions/{id}` → `{ "word": <WordDetail>, "change_id": 42 }` (if returning updated word) or `{ "change_id": 42 }`
  - `DELETE /types/{id}` → `{ "types": [...], "change_id": 42 }` (or `{ "change_id": 42 }`)
  - `DELETE /authors/{id}` → `{ "authors": [...], "change_id": 42 }` (or `{ "change_id": 42 }`)

---

## 5. Error Responses

| Status             | Condition                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| `400 Bad Request`  | Non-restorable action (`create`/`restore`), missing or invalid `before_json`                        |
| `401 Unauthorized` | Missing or invalid Bearer token                                                                     |
| `403 Forbidden`    | Token lacks write/admin permissions                                                                 |
| `404 Not Found`    | `change_log` entry `id` does not exist                                                              |
| `409 Conflict`     | Entry already reverted (`reverted_by IS NOT NULL`), or FK/unique constraint conflict during restore |

---

## 6. Acceptance Criteria & Tests

1. Deleting a word with definitions + `connect_words` + `connect_authors` creates a `change_log` entry with `action='delete'`, non-null `before_json`, server-resolved `actor`, and removes the word from operational tables and search index.
2. Calling `POST /changes/{delete_id}/restore` restores the word with the **same `id`**, all definitions (including `slots` and `grammar_code`), and all links; search finds the word again; original row has `reverted_by = restore_change_id`; a new `restore` row exists in `change_log`.
3. Calling `POST /changes/{delete_id}/restore` a second time returns `409 Conflict`.
4. Passing a spoofed `actor` field in a client request does **not** override the token-derived `actor`.
5. `GET /changes?action=delete&only_unreverted=true` returns only currently restorable deleted items (Trash).
6. Unauthenticated calls to `GET /changes` and `POST /changes/{id}/restore` return `401 Unauthorized`.
