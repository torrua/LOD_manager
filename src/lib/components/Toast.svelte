<script lang="ts">
  import { app } from '../store.svelte';
</script>

{#if app.toast}
  <div
    class={[
      'toast',
      {
        ok: app.toast.kind === 'ok',
        err: app.toast.kind === 'err',
        info: app.toast.kind === 'info',
        'has-action': Boolean(app.toast.actionLabel && app.toast.onAction),
      },
    ]}
    role="status"
    aria-live="polite"
  >
    <span class="toast-msg">{app.toast.msg}</span>
    {#if app.toast.actionLabel && app.toast.onAction}
      <button
        type="button"
        class="toast-action"
        onclick={() => {
          const fn = app.toast?.onAction;
          app.toast = null;
          fn?.();
        }}
      >
        {app.toast.actionLabel}
      </button>
    {/if}
  </div>
{/if}

<style>
  /* sit above bottom-bar on compact, symmetric bottom-right corner on desktop */
  .toast {
    position: fixed;
    bottom: 1rem;
    right: 1rem;
    z-index: var(--z-toast);
    padding: 0.42rem 0.85rem;
    border-radius: var(--r-md);
    font-size: var(--fs-sm);
    font-weight: 600;
    border: 1px solid var(--border2);
    background: var(--surf3);
    color: var(--text);
    box-shadow: 0 4px 16px var(--shd);
    animation: toast-in 180ms ease;
    pointer-events: none;
    max-width: 340px;
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
  }
  .toast.has-action {
    pointer-events: auto;
  }
  .toast.ok {
    color: var(--green);
    border-color: var(--green-d);
    background: var(--surf3);
  }
  .toast.err {
    color: var(--red);
    border-color: var(--red-d);
    background: var(--surf3);
  }
  .toast.info {
    color: var(--blue);
    border-color: var(--blue-d);
    background: var(--surf3);
  }
  .toast-msg {
    min-width: 0;
  }
  .toast-action {
    flex-shrink: 0;
    background: transparent;
    border: 1px solid var(--gold-d);
    border-radius: var(--r-sm);
    color: var(--gold);
    font-family: inherit;
    font-size: var(--fs-xs);
    font-weight: 600;
    padding: 0.18rem 0.5rem;
    cursor: pointer;
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast);
  }
  .toast-action:hover {
    background: var(--gold-g);
    border-color: var(--gold);
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @keyframes toast-in-mob {
    from {
      opacity: 0;
      transform: translateX(-50%) translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
  }
  /* compact: centre horizontally above bottom bar */
  @media (max-width: 640px) {
    .toast {
      left: 50%;
      right: auto;
      transform: translateX(-50%);
      text-align: center;
      bottom: calc(var(--mob-bar-h, 56px) + env(safe-area-inset-bottom, 0px) + 1rem);
      max-width: 88vw;
      width: auto;
      word-wrap: break-word;
      animation: toast-in-mob 180ms ease;
    }
  }
</style>
