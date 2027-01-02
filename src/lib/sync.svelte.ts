import { invoke } from '@tauri-apps/api/core';
import { getApiBase, getApiToken } from './api/httpAdapter';
import { formatApiError, parseApiError } from './api/problem';
import { isTauri } from './api';
import {
  app,
  loadWords,
  loadEvents,
  loadTypes,
  loadAuthors,
  loadDbStats,
  logDebug,
  toast,
} from './store.svelte';
import { t } from './i18n/index.svelte';
import type { ChangeLogItem } from '../types';

export interface SyncStatusResponse {
  latest_change_id: number;
  min_available_change_id?: number;
  server_time: string;
  db_version?: number;
  db_release?: string;
}

export interface SyncPushOpResult {
  op_id: string;
  status: 'applied' | 'duplicate' | 'conflict' | 'error';
  entity_type?: string;
  local_entity_id?: number;
  server_entity_id?: number;
  server_change_id?: number;
  remote_change_id?: number;
  remote_actor?: string | null;
  reason?: string | null;
  conflict_fields?: string[];
  local?: Record<string, unknown> | null;
  remote?: Record<string, unknown> | null;
  message?: string | null;
}

export interface SyncConflict extends SyncPushOpResult {
  originalOp: PushOperationPayload;
}

interface PushOperationPayload {
  op_id: string;
  entity_type: string;
  entity_id: number;
  action: string;
  created_at: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  base_change_id?: number;
  force: boolean;
}

interface SyncPushResponse {
  latest_change_id: number;
  applied_count: number;
  duplicate_count: number;
  conflict_count: number;
  error_count: number;
  id_map: Record<string, Record<string, number>>;
  results: SyncPushOpResult[];
}

interface ApiChangeRow {
  id: number;
  op_id: string | null;
  entity_type: string;
  entity_id: number;
  action: string;
  actor: string;
  source: string;
  created_at: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

interface PullResponse {
  items: ApiChangeRow[];
  latest_change_id: number;
  min_available_change_id?: number;
  has_more: boolean;
}

interface StoredSyncState {
  lastSyncChangeId: number;
  lastPushedLocalId: number;
  syncedOpIds: string[];
  clientId: string;
  resetRequired: boolean;
  pendingLocalCount: number;
  minAvailableChangeId: number | null;
}

export const syncState = $state({
  syncing: false,
  checking: false,
  serverLatestId: null as number | null,
  lastSyncId: 0,
  lastSyncTime: '' as string,
  lastError: '' as string,
  conflicts: [] as SyncConflict[],
  resetRequired: false,
  pendingLocalCount: 0,
  minAvailableChangeId: null as number | null,
});

function stateKey(): string {
  return `lod-sync::${app.dbPath || 'default'}::${getApiBase() || 'origin'}`;
}

function loadSyncState(): StoredSyncState {
  try {
    const raw = localStorage.getItem(stateKey());
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSyncState>;
      return {
        lastSyncChangeId: typeof parsed.lastSyncChangeId === 'number' ? parsed.lastSyncChangeId : 0,
        lastPushedLocalId:
          typeof parsed.lastPushedLocalId === 'number' ? parsed.lastPushedLocalId : 0,
        syncedOpIds: Array.isArray(parsed.syncedOpIds) ? parsed.syncedOpIds : [],
        clientId: parsed.clientId || `desktop-${Math.random().toString(36).slice(2, 10)}`,
        resetRequired: parsed.resetRequired === true,
        pendingLocalCount:
          typeof parsed.pendingLocalCount === 'number' && parsed.pendingLocalCount >= 0
            ? parsed.pendingLocalCount
            : 0,
        minAvailableChangeId:
          typeof parsed.minAvailableChangeId === 'number' ? parsed.minAvailableChangeId : null,
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return {
    lastSyncChangeId: 0,
    lastPushedLocalId: 0,
    syncedOpIds: [],
    clientId: `desktop-${Math.random().toString(36).slice(2, 10)}`,
    resetRequired: false,
    pendingLocalCount: 0,
    minAvailableChangeId: null,
  };
}

function applyState(st: StoredSyncState) {
  syncState.lastSyncId = st.lastSyncChangeId;
  syncState.resetRequired = st.resetRequired;
  syncState.pendingLocalCount = st.pendingLocalCount;
  syncState.minAvailableChangeId = st.minAvailableChangeId;
}

function saveSyncState(st: StoredSyncState) {
  // Keep last 2000 synced op_ids to avoid unbounded localStorage growth
  const trimmed: StoredSyncState = {
    ...st,
    syncedOpIds: st.syncedOpIds.slice(-2000),
  };
  localStorage.setItem(stateKey(), JSON.stringify(trimmed));
  applyState(trimmed);
}

export function hydrateSyncState() {
  applyState(loadSyncState());
}

/** Number of server changes newer than the local pull cursor. */
export function remoteAheadCount(): number {
  if (syncState.serverLatestId === null) return 0;
  return Math.max(0, syncState.serverLatestId - syncState.lastSyncId);
}

function apiHeaders(): HeadersInit {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getApiToken();
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function parseJsonObj(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Collapse local create → delete pairs for the same unsynced (entity_type, entity_id). */
function collapseLocalOps(items: ChangeLogItem[]): ChangeLogItem[] {
  const createdIds = new Set<string>();
  const cancelledIds = new Set<string>();
  for (const it of items) {
    const k = `${it.entity_type}:${it.entity_id}`;
    if (it.action === 'create') createdIds.add(k);
    if (it.action === 'delete' && createdIds.has(k)) cancelledIds.add(k);
  }
  return items.filter((it) => !cancelledIds.has(`${it.entity_type}:${it.entity_id}`));
}

export async function checkSyncStatus(): Promise<SyncStatusResponse | null> {
  const base = getApiBase();
  if (!base) {
    syncState.lastError = t('sync.noApiUrl');
    return null;
  }
  syncState.checking = true;
  syncState.lastError = '';
  try {
    const res = await fetch(`${base}/api/v2/sync/status`, { headers: apiHeaders() });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as SyncStatusResponse;
    syncState.serverLatestId = data.latest_change_id;
    logDebug(`[SYNC] status ok (latest=${data.latest_change_id})`);
    const st = loadSyncState();
    if (typeof data.min_available_change_id === 'number') {
      st.minAvailableChangeId = data.min_available_change_id;
      saveSyncState(st);
    } else {
      applyState(st);
    }
    return data;
  } catch (e) {
    syncState.lastError = formatApiError(e);
    logDebug(`[SYNC] status error: ${syncState.lastError}`);
    return null;
  } finally {
    syncState.checking = false;
  }
}

async function applyIdMap(idMap: Record<string, Record<string, number>>) {
  for (const [entityType, mapping] of Object.entries(idMap)) {
    for (const [localStr, serverId] of Object.entries(mapping)) {
      const localId = Number(localStr);
      if (Number.isFinite(localId) && Number.isFinite(serverId) && localId !== serverId) {
        await invoke('remap_local_id', { entityType, localId, serverId });
      }
    }
  }
}

export async function runTwoWaySync(opts?: {
  silentDoneToast?: boolean;
  initialPullCursor?: number;
}): Promise<boolean> {
  if (!isTauri || !app.dbOpen || app.remoteApi || syncState.syncing) return false;
  const base = getApiBase();
  if (!base) {
    toast(t('sync.noApiUrl'), 'err');
    return false;
  }

  syncState.syncing = true;
  syncState.lastError = '';
  logDebug('[SYNC] start');

  const st = loadSyncState();
  const syncedSet = new Set(st.syncedOpIds);
  let pushedCount = 0;
  let duplicateCount = 0;
  let pulledCount = 0;
  const newConflicts: SyncConflict[] = [];

  try {
    // 1. Collect ALL local unsynced ops (chronological order, no 500-row cap)
    const allLocal = await invoke<ChangeLogItem[]>('list_pending_changes', {
      afterId: st.lastPushedLocalId,
    });
    const unsynced = allLocal.filter((c) => !c.op_id || !syncedSet.has(c.op_id));
    const pending = collapseLocalOps(unsynced);
    const highestLocalId =
      allLocal.length > 0
        ? (allLocal[allLocal.length - 1]?.id ?? st.lastPushedLocalId)
        : st.lastPushedLocalId;

    // 2. Push in chunks of <= 100
    const token = getApiToken();
    if (pending.length > 0 && !token) {
      st.pendingLocalCount = pending.length;
      saveSyncState(st);
      toast(t('sync.needToken'), 'err');
      return false;
    }

    let maxContiguousLocalId = st.lastPushedLocalId;
    let firstBlockedLocalId: number | null = null;
    for (let i = 0; i < pending.length; i += 100) {
      const chunk = pending.slice(i, i + 100);
      const operations: PushOperationPayload[] = chunk.map((c) => ({
        op_id: c.op_id ?? `local-${c.id}`,
        entity_type: c.entity_type,
        entity_id: c.entity_id,
        action: c.action,
        created_at: c.created_at,
        before: parseJsonObj(c.before_json),
        after: parseJsonObj(c.after_json),
        base_change_id: st.lastSyncChangeId,
        force: false,
      }));

      const res = await fetch(`${base}/api/v2/sync/push`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          client_id: st.clientId,
          base_change_id: st.lastSyncChangeId,
          operations,
        }),
      });
      if (!res.ok) {
        throw await parseApiError(res);
      }
      const data = (await res.json()) as SyncPushResponse;
      if (data.id_map) {
        await applyIdMap(data.id_map);
      }

      for (let j = 0; j < data.results.length; j++) {
        const r = data.results[j];
        const orig = operations[j];
        const localRow = chunk[j];
        if (!r || !orig || !localRow) continue;
        if (r.status === 'applied' || r.status === 'duplicate') {
          syncedSet.add(orig.op_id);
          if (firstBlockedLocalId === null && localRow.id > maxContiguousLocalId) {
            maxContiguousLocalId = localRow.id;
          }
          if (r.status === 'applied') pushedCount += 1;
          else duplicateCount += 1;
        } else if (r.status === 'conflict') {
          firstBlockedLocalId ??= localRow.id;
          newConflicts.push({ ...r, originalOp: orig });
        } else if (r.status === 'error') {
          firstBlockedLocalId ??= localRow.id;
          syncState.lastError = r.message ?? 'Sync push error';
        }
      }
    }

    // If nothing blocked, also advance past any collapsed create->delete pairs
    if (firstBlockedLocalId === null && highestLocalId > maxContiguousLocalId) {
      maxContiguousLocalId = highestLocalId;
    }

    st.lastPushedLocalId = maxContiguousLocalId;
    st.syncedOpIds = Array.from(syncedSet);
    saveSyncState(st);

    // 3. Pull incremental changes from server
    let cursor = opts?.initialPullCursor ?? st.lastSyncChangeId;
    let pullResetHit = false;
    let hasMore = true;
    while (hasMore) {
      const pullRes = await fetch(`${base}/api/v2/sync/pull?since_id=${cursor}&limit=200`, {
        headers: apiHeaders(),
      });
      if (!pullRes.ok) {
        const err = await parseApiError(pullRes);
        if (err.resetRequired) {
          pullResetHit = true;
          syncState.lastError = t('sync.resetRequired');
          if (err.minAvailableChangeId !== null) {
            st.minAvailableChangeId = err.minAvailableChangeId;
          }
          st.resetRequired = true;
          st.pendingLocalCount = Math.max(0, pending.length - pushedCount - duplicateCount);
          break;
        }
        throw err;
      }
      const data = (await pullRes.json()) as PullResponse;
      if (typeof data.min_available_change_id === 'number') {
        syncState.minAvailableChangeId = data.min_available_change_id;
      }
      const toApply = data.items
        .filter((it) => !it.op_id || !syncedSet.has(it.op_id))
        .map((it) => ({
          op_id: it.op_id,
          entity_type: it.entity_type,
          entity_id: it.entity_id,
          action: it.action,
          actor: it.actor,
          source: it.source,
          created_at: it.created_at,
          before_json: it.before ? JSON.stringify(it.before) : null,
          after_json: it.after ? JSON.stringify(it.after) : null,
        }));

      if (toApply.length > 0) {
        pulledCount += await invoke<number>('apply_remote_changes', { changes: toApply });
      }
      const lastItem = data.items[data.items.length - 1];
      if (lastItem && lastItem.id > cursor) {
        cursor = lastItem.id;
      } else if (!data.has_more && data.latest_change_id > cursor) {
        cursor = data.latest_change_id;
      }
      syncState.serverLatestId = data.latest_change_id;
      hasMore = data.has_more && data.items.length > 0;
    }

    if (!pullResetHit) {
      st.lastSyncChangeId = cursor;
      st.resetRequired = false;
      st.pendingLocalCount = 0;
    }
    saveSyncState(st);
    syncState.lastSyncTime = new Date().toLocaleTimeString();
    syncState.conflicts = newConflicts;

    // 4. Refresh UI
    await Promise.all([loadWords(), loadEvents(), loadTypes(), loadAuthors(), loadDbStats()]);
    logDebug(
      `[SYNC] done (pushed=${pushedCount}, pulled=${pulledCount}, conflicts=${newConflicts.length}, reset=${pullResetHit})`
    );

    if (newConflicts.length > 0) {
      toast(t('sync.conflictsFound', { count: newConflicts.length }), 'info');
    } else if (pullResetHit) {
      toast(t('sync.resetRequired'), 'err');
    } else if (!opts?.silentDoneToast) {
      toast(t('sync.done', { pushed: pushedCount, pulled: pulledCount }), 'ok');
    }
    return !pullResetHit && newConflicts.length === 0 && !syncState.lastError;
  } catch (e) {
    const msg = formatApiError(e);
    syncState.lastError = msg;
    toast(msg, 'err');
    return false;
  } finally {
    syncState.syncing = false;
  }
}

export async function resetAndResync(): Promise<void> {
  if (!isTauri || !app.dbOpen || app.remoteApi || syncState.syncing) return;

  const base = getApiBase();
  if (base) {
    syncState.syncing = true;
    syncState.lastError = '';
    try {
      const headers: Record<string, string> = {};
      const token = getApiToken();
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const exportUrl = `${base}/api/v2/export/db`;
      logDebug('[SYNC] Downloading full snapshot /api/v2/export/db');
      const res = await fetch(exportUrl, { headers });

      if (res.status === 404 || res.status === 405) {
        logDebug(`[SYNC] export/db unavailable (${res.status}), falling back to cursor reset`);
        syncState.syncing = false;
      } else if (!res.ok) {
        const apiErr = await parseApiError(res);
        syncState.lastError = formatApiError(apiErr);
        toast(syncState.lastError, 'err');
        return;
      } else {
        const rawCursor = res.headers.get('X-LOD-Latest-Change-Id');
        const latestChangeId = rawCursor !== null ? Number.parseInt(rawCursor, 10) : Number.NaN;
        if (!Number.isInteger(latestChangeId) || latestChangeId < 0) {
          throw new Error('Missing or invalid X-LOD-Latest-Change-Id header');
        }

        const buf = await res.arrayBuffer();
        const bytes = Array.from(new Uint8Array(buf));
        await invoke('replace_database_from_bytes', { bytes });

        const prev = loadSyncState();
        saveSyncState({
          ...prev,
          lastSyncChangeId: latestChangeId,
          lastPushedLocalId: 0,
          syncedOpIds: [],
          resetRequired: false,
          pendingLocalCount: 0,
          minAvailableChangeId: null,
        });
        syncState.serverLatestId = latestChangeId;
        syncState.lastSyncTime = new Date().toISOString();
        syncState.conflicts = [];

        await Promise.allSettled([
          loadWords(),
          loadEvents(),
          loadTypes(),
          loadAuthors(),
          loadDbStats(),
        ]);

        logDebug(`[SYNC] Replaced DB from snapshot (cursor=${latestChangeId})`);
        toast(t('sync.resetDone'), 'ok');
        return;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      syncState.lastError = msg;
      logDebug(`[SYNC] Snapshot reset failed: ${msg}`);
      toast(msg, 'err');
      return;
    } finally {
      syncState.syncing = false;
    }
  }

  // Fallback for older API servers without /api/v2/export/db:
  // determine the lowest valid server cursor without prematurely overwriting
  // local lastSyncChangeId or dismissing the recovery banner on failure.
  let minAvailable = syncState.minAvailableChangeId;
  if (minAvailable === null) {
    const status = await checkSyncStatus();
    if (status && typeof status.min_available_change_id === 'number') {
      minAvailable = status.min_available_change_id;
    }
  }
  const initialPullCursor =
    typeof minAvailable === 'number' && minAvailable > 1 ? minAvailable - 1 : 0;
  logDebug(`[SYNC] resetAndResync (cursor=${initialPullCursor})`);

  const ok = await runTwoWaySync({ silentDoneToast: true, initialPullCursor });
  if (ok) {
    toast(t('sync.resetDone'), 'ok');
  }
}

export async function resolveConflict(
  conflict: SyncConflict,
  choice: 'local' | 'remote'
): Promise<void> {
  const base = getApiBase();
  const st = loadSyncState();
  if (choice === 'remote') {
    const targetId =
      typeof conflict.server_entity_id === 'number'
        ? conflict.server_entity_id
        : conflict.local_entity_id;
    try {
      if (
        conflict.reason === 'unique_constraint' &&
        conflict.entity_type &&
        typeof conflict.local_entity_id === 'number' &&
        typeof conflict.server_entity_id === 'number' &&
        conflict.local_entity_id !== conflict.server_entity_id
      ) {
        await invoke('remap_local_id', {
          entityType: conflict.entity_type,
          localId: conflict.local_entity_id,
          serverId: conflict.server_entity_id,
        });
      }
      if (conflict.entity_type && typeof targetId === 'number') {
        const remoteAction = conflict.remote ? 'update' : 'delete';
        await invoke('apply_remote_changes', {
          changes: [
            {
              op_id: `resolve-remote-${conflict.remote_change_id ?? conflict.op_id}`,
              entity_type: conflict.entity_type,
              entity_id: targetId,
              action: remoteAction,
              actor: conflict.remote_actor ?? 'server',
              source: 'api',
              created_at: new Date().toISOString(),
              before_json: conflict.local ? JSON.stringify(conflict.local) : null,
              after_json: conflict.remote ? JSON.stringify(conflict.remote) : null,
            },
          ],
        });
      }
    } catch (e) {
      toast(String(e), 'err');
      return;
    }
    st.syncedOpIds = [...st.syncedOpIds, conflict.op_id];
    saveSyncState(st);
    syncState.conflicts = syncState.conflicts.filter((c) => c.op_id !== conflict.op_id);
    await Promise.all([loadWords(), loadEvents(), loadTypes(), loadAuthors(), loadDbStats()]);
    toast(t('sync.resolvedRemote'), 'ok');
    return;
  }

  // Keep local: re-push with force: true
  const forcedOp: PushOperationPayload = {
    ...conflict.originalOp,
    force: true,
    op_id: `${conflict.originalOp.op_id}-force`,
  };
  let data: SyncPushResponse;
  try {
    const res = await fetch(`${base}/api/v2/sync/push`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        client_id: st.clientId,
        base_change_id: st.lastSyncChangeId,
        operations: [forcedOp],
      }),
    });
    if (!res.ok) {
      toast(formatApiError(await parseApiError(res)), 'err');
      return;
    }
    data = (await res.json()) as SyncPushResponse;
    if (data.id_map) {
      await applyIdMap(data.id_map);
    }
  } catch (e) {
    toast(formatApiError(e), 'err');
    return;
  }

  const first = data.results[0];
  if (!first || (first.status !== 'applied' && first.status !== 'duplicate')) {
    toast(first?.message ?? 'Sync conflict resolution failed', 'err');
    return;
  }

  if (data.latest_change_id > st.lastSyncChangeId) {
    st.lastSyncChangeId = data.latest_change_id;
  }
  st.syncedOpIds = [...st.syncedOpIds, conflict.op_id, forcedOp.op_id];
  saveSyncState(st);
  syncState.conflicts = syncState.conflicts.filter((c) => c.op_id !== conflict.op_id);
  await Promise.all([loadWords(), loadEvents(), loadTypes(), loadAuthors(), loadDbStats()]);
  toast(t('sync.resolvedLocal'), 'ok');
}
