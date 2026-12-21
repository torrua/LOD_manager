# Specification: Two-Way Sync Protocol (`loglan_api` ↔ `LOD Manager`)

**Feature Branch**: `004-api-two-way-sync`
**Created**: 2026-12-21
**Status**: Implemented (`loglan_api` `fe30002` & `LOD Manager`)
**Depends On**: [`003-api-change-log-and-undo`](../003-api-change-log-and-undo/spec.md) (already live on `loglan_api` v2.0.0)

---

## 1. Goal

Enable reliable, lossless **two-way synchronization** between local SQLite databases in `LOD Manager` (Desktop / Android) and the central `loglan_api` server, using the existing append-only `change_log` table with `op_id`.

Guarantees:

1. **Incremental Pull (`since_id`)**: clients fetch only changes newer than their stored cursor, in strict monotonic `id ASC` order, with pagination (`has_more`).
2. **Idempotent Push (`op_id`)**: retrying a failed/timed-out push never duplicates mutations or corrupts state.
3. **Offline Create ID Remapping (`id_map`)**: newly created local entities receive canonical server IDs; the server returns `{ entity_type: { local_id: server_id } }` and remaps dependent rows (`definitions.word_id`, `connect_words`, `connect_authors`, `connect_keys`) inside the batch.
4. **Conflict Detection (No Silent Overwrites)**: if the server modified an entity after the client's `last_sync_change_id` / `base_json`, the server returns the conflict with both `local` and `remote` snapshots so the user can choose which version wins.
5. **Server-Authoritative `actor`**: `actor` is always resolved from the server auth token, never trusted from the client payload.
6. **`torrua/loglan_core` Parity**: all operational tables remain 100% compatible with `loglan_core`.

---

## 2. Schema Addition

Add an index on `change_log.op_id` for fast idempotency lookups during push:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_change_log_op_id
  ON change_log(op_id)
  WHERE op_id IS NOT NULL;
```

_(Note: on MySQL/older engines without partial indexes, use a normal `UNIQUE` index on `op_id` since `NULL` values are distinct.)_

---

## 3. Endpoints Contract

### 3.1. `GET /api/v2/sync/status`

Lightweight check so the client knows whether a pull is needed before fetching changes.

- **Auth**: Optional (same as read endpoints) — or Bearer/APIKey/TelegramInitData if private.
- **Response `200 OK`**:

```json
{
  "latest_change_id": 142,
  "server_time": "2026-12-21T10:50:00Z",
  "db_version": 4,
  "db_release": "4.5.9"
}
```

_(If `change_log` is empty, `latest_change_id` is `0`.)_

---

### 3.2. `GET /api/v2/changes` (extend existing endpoint)

Keep all existing parameters (`limit`, `entity_type`, `action`, `only_unreverted`) and add:

- **`since_id`** (optional integer `>= 0`):
  - When `since_id` is **provided**:
    - Return only rows with `id > since_id`.
    - Sort in **`ORDER BY id ASC`** (chronological replay order for sync!).
    - Respect `limit` (clamped `1..500`, default `200`).
  - When `since_id` is **omitted**:
    - Keep existing behavior (`ORDER BY id DESC`) so the History tab stays unchanged.

- **Optional headers or envelope**:
  - To stay backward-compatible with `ChangeLogItem[]`, keep returning a JSON array `ChangeLogItem[]` and add response header:
    - `X-Sync-Latest-Id: <max id in change_log>`
    - `X-Sync-Has-More: true|false`

  _(Client advances its cursor to the last item's `id` and loops while `X-Sync-Has-More === "true"`.)_

---

### 3.3. `POST /api/v2/sync/push`

Applies a batch of local `change_log` operations atomically per operation (or with explicit conflict reporting).

- **Auth**: Required (`HTTPBearer`, `APIKeyHeader`, or `TelegramInitData` with editor/admin permission). `401` / `403` otherwise.
- **Recommended dependency order** when processing operations: `type` → `event` → `author` → `word` → `definition`. (Server should either process in the order received or sort `create` operations by dependency tier.)

#### Request Body

```json
{
  "client_id": "desktop-win-abc123",
  "base_change_id": 140,
  "operations": [
    {
      "op_id": "f47ac10b58cc4372a5670e02b2c3d479",
      "entity_type": "word",
      "entity_id": 10205,
      "action": "create",
      "created_at": "2026-12-21T10:45:00Z",
      "before_json": null,
      "after_json": "{\"word\":{\"id\":10205,\"name\":\"kreni\",...},\"definitions\":[...],\"connect_words\":[],\"connect_authors\":[],\"connect_keys\":[]}",
      "force": false
    },
    {
      "op_id": "9b1deb4d3b7d4bad9bdd2b0d7b3dcb6d",
      "entity_type": "word",
      "entity_id": 42,
      "action": "update",
      "created_at": "2026-12-21T10:46:10Z",
      "before_json": "{\"word\":{\"id\":42,\"name\":\"satci\",\"year\":1989,...}}",
      "after_json": "{\"word\":{\"id\":42,\"name\":\"satci\",\"year\":1990,...}}",
      "force": false
    }
  ]
}
```

#### Per-Operation Rules

1. **Idempotency check**:
   - If `op_id` already exists in `change_log`:
     - Skip re-applying.
     - Add `{ "op_id": "...", "status": "duplicate", "server_change_id": <existing_id> }` to `results`.
2. **Conflict check** (for `update`, `delete`, `restore` when `force !== true`):
   - Check if there is any server `change_log` row for `(entity_type, entity_id)` with `id > base_change_id` (excluding this same `op_id`).
   - Also optionally compare `before_json` against the current server snapshot (field-level mismatch if `base_change_id` is stale).
   - If a conflict is detected:
     - Do **not** mutate the entity.
     - Add a conflict entry containing both `local_json` (`op.after_json` or `null` for delete) and `remote_json` (current server snapshot), plus `remote_change_id` and `remote_actor`.
3. **ID remapping for `create`**:
   - Strip the client's local PK `id` when inserting into the server table; let the server assign the canonical `server_id`.
   - Record `id_map[entity_type][local_id] = server_id`.
   - For subsequent operations in the **same batch** (e.g., a `definition` referencing `word_id = local_word_id`, or `connect_words` / `connect_authors`), rewrite foreign keys using `id_map`.
   - Note: for `action = "restore"`, keep the original `entity_id` (same as `POST /changes/{id}/restore`).
4. **Apply mutation & log**:
   - Execute inside a `SAVEPOINT` per operation (so one conflicting item does not abort clean items in the same batch).
   - Update FTS5 / search index for affected definitions.
   - Insert into `change_log` with:
     - `op_id = op.op_id`
     - `actor = <resolved_from_token>` (ignore any client `actor`)
     - `source = "sync"` (or `"api"`)
     - `created_at = <server_utc_now>`
     - `before_json = <server_before_snapshot>`
     - `after_json = <server_after_snapshot>`
5. **Force overwrite (`force: true`)**:
   - Used when the user explicitly selects **"Keep local"** in the conflict resolution modal.
   - Skips the conflict check, applies the mutation, and still records the overwritten server state in `before_json` so it remains recoverable via History.

#### Response `200 OK`

```json
{
  "latest_change_id": 144,
  "applied_count": 1,
  "duplicate_count": 0,
  "conflict_count": 1,
  "error_count": 0,
  "id_map": {
    "word": { "10205": 10310 }
  },
  "results": [
    {
      "op_id": "f47ac10b58cc4372a5670e02b2c3d479",
      "status": "applied",
      "entity_type": "word",
      "local_entity_id": 10205,
      "server_entity_id": 10310,
      "server_change_id": 143
    },
    {
      "op_id": "9b1deb4d3b7d4bad9bdd2b0d7b3dcb6d",
      "status": "conflict",
      "entity_type": "word",
      "local_entity_id": 42,
      "server_entity_id": 42,
      "remote_change_id": 141,
      "remote_actor": "other_editor",
      "local_json": "{\"word\":{\"id\":42,\"name\":\"satci\",\"year\":1990,...}}",
      "remote_json": "{\"word\":{\"id\":42,\"name\":\"satci\",\"year\":1991,...}}"
    }
  ]
}
```

Possible `status` values: `"applied" | "duplicate" | "conflict" | "error"`.

_(For `"error"`, include `"message": "<reason>"` — e.g., FK constraint violation or invalid snapshot JSON.)_

---

## 4. Client Sync Algorithm (`LOD Manager` — reference for server design)

1. **Preflight**: `GET /api/v2/sync/status` — compare `latest_change_id` with stored `last_sync_change_id` for `(dbPath, apiBase)`.
2. **Push first**: collect local `change_log` rows with `id > last_pushed_local_id` and `op_id NOT IN synced_op_ids`. Send `POST /api/v2/sync/push` with `base_change_id = last_sync_change_id`.
   - Apply `id_map` to local DB if any new entities were remapped.
   - Mark `applied` and `duplicate` `op_id`s as synced.
   - If `conflicts.length > 0`, show side-by-side resolution dialog:
     - **Keep local** → re-push that operation with `force: true`.
     - **Take server** → drop local op from queue; next Pull overwrites with server snapshot.
3. **Pull**: loop `GET /api/v2/changes?since_id=<last_sync_change_id>&limit=200`:
   - Skip rows whose `op_id` was just pushed by this client.
   - Apply each change in order inside a transaction and update FTS5.
   - Advance `last_sync_change_id` to the last received `id`.
   - Stop when `X-Sync-Has-More` is `false`.
4. **Refresh UI**: reload words/events/types/authors/stats.

---

## 5. Error Responses

| Status                     | Condition                                                                    |
| -------------------------- | ---------------------------------------------------------------------------- |
| `400 Bad Request`          | Empty/malformed payload, invalid `entity_type` or `action`                   |
| `401 Unauthorized`         | Missing or invalid Bearer / API key / Telegram initData                      |
| `403 Forbidden`            | Token lacks editor/admin permissions                                         |
| `422 Unprocessable Entity` | Schema validation error (e.g., `operations` > 500 items, invalid `since_id`) |

---

## 6. Acceptance Criteria & Tests

1. **`GET /api/v2/sync/status`** returns `latest_change_id: 0` on empty `change_log`, and increments after each mutation.
2. **`GET /api/v2/changes?since_id=N`** returns rows strictly with `id > N` sorted `ASC`, plus `X-Sync-Latest-Id` and `X-Sync-Has-More`. Omitting `since_id` preserves `DESC` order.
3. **Idempotency**: sending the exact same `op_id` twice returns `status: "applied"` first and `status: "duplicate"` second without creating duplicate rows.
4. **Offline create + dependent definition**: pushing a `create` word (`local_id=9999`) followed by a `create` definition (`word_id=9999`) creates both with canonical server IDs, links the definition to the new server word ID, and returns `id_map.word["9999"]`.
5. **Conflict detection**: when server modifies word `42` at change `141` and client pushes an update for word `42` with `base_change_id=140`, response reports `status: "conflict"` with both `local_json` and `remote_json`, leaving server row unchanged.
6. **Force resolution**: re-pushing the conflicting op with `force: true` applies the update, logs `before_json` = previous server state, and increments `latest_change_id`.
7. **Auth & `actor`**: unauthenticated `POST /api/v2/sync/push` returns `401`; `actor` is always derived from the server token.
