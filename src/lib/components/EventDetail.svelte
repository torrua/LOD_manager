<script lang="ts">
  import Icon from './Icon.svelte';
  import { app, deleteEvent, selectWordByName, getEventWords } from '../store.svelte';
  import { t } from '../i18n/index.svelte';
  import type { EventItem } from '../../types';

  const { event }: { event: EventItem } = $props();

  let confirmDel = $state(false);
  let wordsAdded = $state<string[]>([]);
  let wordsRemoved = $state<string[]>([]);
  let loadingWords = $state(false);
  // collapsed state: true = collapsed
  let addedOpen = $state(false);
  let removedOpen = $state(false);

  $effect(() => {
    const id = event.id;
    wordsAdded = [];
    wordsRemoved = [];
    loadingWords = true;
    addedOpen = false;
    removedOpen = false;
    getEventWords(id)
      .then(([a, r]) => {
        if (event.id === id) {
          wordsAdded = a;
          wordsRemoved = r;
        }
      })
      .catch(() => {})
      .finally(() => {
        if (event.id === id) {
          loadingWords = false;
        }
      });
  });

  function clickWord(name: string) {
    selectWordByName(name);
  }
</script>

<div class="ed">
  <!-- ── Header ── -->
  <div class="ed-header">
    <h1 class="ed-name">{event.name}</h1>
    <div class="ed-acts edit-fade" aria-hidden={app.readonly}>
      <button
        class="btn btn-ic btn-keycap btn-au"
        title={t('event.edit')}
        disabled={app.readonly}
        onclick={() => {
          app.panel = 'event-form';
          app.editing = true;
        }}
      >
        <Icon name="edit" size={16} />
      </button>
      <button
        class="btn btn-ic btn-keycap btn-r"
        title={t('event.delete')}
        disabled={app.readonly}
        onclick={() => (confirmDel = true)}
      >
        <Icon name="delete" size={16} />
      </button>
    </div>
  </div>

  <!-- ── Meta chips ── -->
  <div class="ed-meta">
    {#if event.date}
      <div class="mc">
        <span class="mc-lbl">{t('event.date')}</span>
        <span class="mc-val">{event.date}</span>
      </div>
    {/if}
    {#if event.annotation}
      <div class="mc">
        <span class="mc-lbl">{t('event.code')}</span>
        <span class="mc-val mono">{event.annotation}</span>
      </div>
    {/if}
    {#if event.suffix}
      <div class="mc">
        <span class="mc-lbl">{t('event.suffix')}</span>
        <span class="mc-val mono">{event.suffix}</span>
      </div>
    {/if}
  </div>

  <!-- ── Notes ── -->
  {#if event.notes}
    <section class="ed-section">
      <div class="sec-hd plain">
        <span class="sec-title">{t('event.notes')}</span>
      </div>
      <p class="ed-notes">{event.notes}</p>
    </section>
  {/if}

  <!-- ── Words ── -->
  {#if loadingWords}
    <div class="ed-loading">{t('event.loadingWords')}</div>
  {:else}
    {#if wordsAdded.length > 0}
      <section class="ed-section">
        <button class="sec-hd" onclick={() => (addedOpen = !addedOpen)}>
          <span class="sec-title add">{t('event.wordsAdded')}</span>
          <span class="sec-cnt">{wordsAdded.length}</span>
          <span class="sec-arrow" class:open={addedOpen}>›</span>
        </button>
        {#if addedOpen}
          <div class="word-chips">
            {#each wordsAdded as name}
              <button class="wchip" onclick={() => clickWord(name)}>{name}</button>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    {#if wordsRemoved.length > 0}
      <section class="ed-section">
        <button class="sec-hd" onclick={() => (removedOpen = !removedOpen)}>
          <span class="sec-title rem">{t('event.wordsRemoved')}</span>
          <span class="sec-cnt">{wordsRemoved.length}</span>
          <span class="sec-arrow" class:open={removedOpen}>›</span>
        </button>
        {#if removedOpen}
          <div class="word-chips">
            {#each wordsRemoved as name}
              <button class="wchip rem" onclick={() => clickWord(name)}>{name}</button>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    {#if wordsAdded.length === 0 && wordsRemoved.length === 0}
      <div class="ed-empty">{t('event.noChanges')}</div>
    {/if}
  {/if}
</div>

<!-- ── Delete confirm ── -->
{#if confirmDel}
  <div
    class="modal-overlay"
    onclick={() => (confirmDel = false)}
    onkeydown={(e) => e.key === 'Escape' && (confirmDel = false)}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div class="modal" role="presentation" onclick={(e) => e.stopPropagation()}>
      <div class="modal-title">{t('event.deleteTitle', { name: event.name })}</div>
      <p class="modal-body">{t('event.deleteBody')}</p>
      <div class="modal-actions">
        <button class="btn btn-keycap" onclick={() => (confirmDel = false)}>
          {t('common.cancel')}
        </button>
        <button
          class="btn btn-r btn-keycap"
          onclick={() => {
            confirmDel = false;
            deleteEvent(event.id);
          }}
        >
          {t('common.delete')}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .ed-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    margin-bottom: 0.5rem;
  }
  .ed-name {
    font-size: var(--fs-xl);
    font-weight: 700;
    color: var(--text);
    margin: 0;
    line-height: 1.2;
  }
  .ed-acts {
    display: flex;
    gap: 0.25rem;
    flex-shrink: 0;
  }

  .ed-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-bottom: 0.75rem;
  }
  .mc {
    display: flex;
    flex-direction: column;
    gap: 0.14rem;
    padding: 0.36rem 0.65rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    min-width: 64px;
  }
  .mc :global(.mc-val) {
    display: block;
    text-align: left;
    width: 100%;
  }
  /* mc-lbl, mc-val are global tokens from App.svelte */
  .mc-val.mono {
    font-family: 'ui-monospace', 'Cascadia Code', 'Consolas', monospace;
  }

  .ed-section {
    margin-bottom: 0.75rem;
  }

  /* section header — button for collapsible, div for plain */
  .sec-hd {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin-bottom: 0.38rem;
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    text-align: left;
    font: inherit;
    -webkit-tap-highlight-color: transparent;
  }
  .sec-hd.plain {
    cursor: default;
  }
  .sec-hd:not(.plain):hover .sec-title {
    opacity: 0.8;
  }

  .sec-title {
    font-size: var(--fs-label);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--text3);
  }
  .sec-title.add {
    color: var(--green);
  }
  .sec-title.rem {
    color: var(--red);
  }

  /* divider line between title and right-aligned count + arrow */
  .sec-hd::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
    order: 1;
  }

  .sec-cnt {
    order: 2;
    font-size: var(--fs-label);
    font-weight: 700;
    padding: 2px 6px;
    border-radius: var(--r-sm);
    background: var(--surf2);
    color: var(--text2);
    border: 1px solid var(--border);
    flex-shrink: 0;
  }
  .sec-arrow {
    order: 3;
    font-size: var(--fs-md);
    color: var(--text3);
    flex-shrink: 0;
    transform: rotate(90deg);
    transition: transform 180ms ease;
    display: inline-block;
    line-height: 1;
    margin-right: 0.1rem;
  }
  .sec-arrow.open {
    transform: rotate(-90deg);
  }

  .ed-notes {
    font-size: var(--fs-base);
    color: var(--text2);
    line-height: 1.65;
    margin: 0;
    padding: 0.48rem 0.6rem;
    background: var(--surf2);
    border-radius: var(--r-md);
    border: 1px solid var(--border);
  }

  .word-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.28rem;
    padding: 0.1rem 0;
  }
  .wchip {
    padding: 0.22rem 0.52rem;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    font-weight: 500;
    color: var(--teal);
    background: var(--teal-g);
    border: 1px solid var(--teal-d);
    border-radius: var(--r-md);
    cursor: pointer;
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast);
    -webkit-tap-highlight-color: transparent;
  }
  .wchip:hover {
    background: color-mix(in srgb, var(--teal) 18%, transparent);
    border-color: var(--teal);
  }
  .wchip.rem {
    color: var(--text3);
    background: var(--surf2);
    border-color: var(--border);
  }
  .wchip.rem:hover {
    background: var(--red-g);
    border-color: var(--red-d);
    color: var(--red, var(--red));
  }

  .ed-empty {
    font-size: var(--fs-sm);
    color: var(--text3);
    padding: 0.6rem 0;
    font-style: italic;
  }
  .ed-loading {
    font-size: var(--fs-xs);
    color: var(--text3);
    padding: 0.6rem 0;
  }
</style>
