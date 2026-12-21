<script lang="ts">
  import { syncState, resolveConflict } from '../sync.svelte';
  import { t } from '../i18n/index.svelte';

  let busy = $state(false);
  const current = $derived(syncState.conflicts[0] ?? null);

  async function pick(choice: 'local' | 'remote') {
    if (!current || busy) return;
    busy = true;
    try {
      await resolveConflict(current, choice);
    } finally {
      busy = false;
    }
  }

  function formatJson(obj: Record<string, unknown> | null | undefined): string {
    if (!obj) return '—';
    try {
      return JSON.stringify(obj, null, 2);
    } catch {
      return String(obj);
    }
  }
</script>

{#if current}
  <div class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="sync-conflict-title">
    <div class="modal sync-conflict-modal">
      <div class="modal-title" id="sync-conflict-title">
        {t('sync.conflictTitle')} ({syncState.conflicts.length})
      </div>
      <p class="modal-body">
        <strong>{current.entity_type}</strong> #{current.server_entity_id ??
          current.local_entity_id}
        {#if current.remote_actor}
          · {t('sync.conflictActor', { actor: current.remote_actor })}
        {/if}
      </p>
      {#if current.conflict_fields && current.conflict_fields.length > 0}
        <p class="cf-fields">
          {t('sync.conflictFields')}: {current.conflict_fields.join(', ')}
        </p>
      {/if}
      <div class="cf-grid">
        <div class="cf-col">
          <div class="cf-lbl">{t('sync.localVersion')}</div>
          <pre class="cf-pre">{formatJson(current.local)}</pre>
        </div>
        <div class="cf-col">
          <div class="cf-lbl">{t('sync.remoteVersion')}</div>
          <pre class="cf-pre">{formatJson(current.remote)}</pre>
        </div>
      </div>
      <div class="modal-actions">
        <button
          type="button"
          class="btn btn-keycap"
          disabled={busy}
          onclick={() => void pick('remote')}
        >
          {t('sync.takeServer')}
        </button>
        <button
          type="button"
          class="btn btn-au btn-keycap"
          disabled={busy}
          onclick={() => void pick('local')}
        >
          {t('sync.keepLocal')}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .sync-conflict-modal {
    max-width: 720px;
    width: 92vw;
  }
  .cf-fields {
    font-size: var(--fs-xs);
    color: var(--gold);
    margin: -0.2rem 0 0.55rem;
  }
  .cf-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem;
    margin-bottom: 0.85rem;
  }
  .cf-col {
    min-width: 0;
  }
  .cf-lbl {
    font-size: var(--fs-label);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text3);
    margin-bottom: 0.25rem;
  }
  .cf-pre {
    margin: 0;
    padding: 0.5rem;
    max-height: 240px;
    overflow: auto;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    font-size: var(--fs-xs);
    color: var(--text);
    white-space: pre-wrap;
    word-break: break-word;
  }
  @media (max-width: 640px) {
    .cf-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
