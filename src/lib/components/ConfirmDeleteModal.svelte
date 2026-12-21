<script lang="ts">
  import { app, cancelPendingDelete, confirmPendingDelete } from '../store.svelte';
  import { t } from '../i18n/index.svelte';

  let busy = $state(false);
  let cancelBtn = $state<HTMLButtonElement | null>(null);

  $effect(() => {
    if (app.pendingDelete) {
      busy = false;
      requestAnimationFrame(() => cancelBtn?.focus());
    }
  });

  async function handleConfirm() {
    if (busy) return;
    busy = true;
    try {
      await confirmPendingDelete();
    } finally {
      busy = false;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelPendingDelete();
    }
  }
</script>

{#if app.pendingDelete}
  <div
    class="modal-overlay"
    onclick={(e) => {
      if (e.target === e.currentTarget) cancelPendingDelete();
    }}
    onkeydown={handleKeydown}
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-del-title"
    tabindex="-1"
  >
    <div class="modal" role="presentation" onclick={(e) => e.stopPropagation()}>
      <div class="modal-title" id="confirm-del-title">{app.pendingDelete.title}</div>
      <p class="modal-body">{app.pendingDelete.message}</p>
      {#if app.pendingDelete.warning}
        <p class="modal-warn">{app.pendingDelete.warning}</p>
      {/if}
      <p class="modal-hint">{t('confirm.undoHint')}</p>
      <div class="modal-actions">
        <button
          type="button"
          class="btn btn-keycap"
          bind:this={cancelBtn}
          disabled={busy}
          onclick={cancelPendingDelete}
        >
          {t('common.cancel')}
        </button>
        <button type="button" class="btn btn-r btn-keycap" disabled={busy} onclick={handleConfirm}>
          {t('common.delete')}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-warn {
    font-size: var(--fs-sm);
    color: var(--red);
    margin: -0.25rem 0 0.45rem;
    line-height: 1.45;
  }
  .modal-hint {
    font-size: var(--fs-xs);
    color: var(--text3);
    margin: 0 0 0.85rem;
    line-height: 1.4;
  }
</style>
