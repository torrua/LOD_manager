<script lang="ts">
  import { app } from '../store.svelte';
</script>

{#if app.toast}
  <div
    class="toast"
    class:ok={app.toast.kind === 'ok'}
    class:err={app.toast.kind === 'err'}
    class:info={app.toast.kind === 'info'}
  >
    {app.toast.msg}
  </div>
{/if}

<style>
  /* sit above bottom-bar on compact, symmetric bottom-right corner on desktop */
  .toast {
    position: fixed;
    bottom: 1rem;
    right: 1rem;
    z-index: 300;
    padding: 0.38rem 0.85rem;
    border-radius: var(--r-md);
    font-size: var(--fs-sm);
    font-weight: 600;
    border: 1px solid var(--border2);
    background: var(--surf3);
    color: var(--text);
    box-shadow: 0 4px 16px var(--shd);
    animation: toast-in 180ms ease;
    pointer-events: none;
    max-width: 280px;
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
      bottom: calc(var(--bb-h, 56px) + 1rem);
      max-width: 80vw;
      width: auto;
      word-wrap: break-word;
      animation: toast-in-mob 180ms ease;
    }
  }
</style>
