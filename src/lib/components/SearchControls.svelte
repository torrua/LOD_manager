<script lang="ts">
  import { app, applyFilter, setPref, setSearchMode } from '../store.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../i18n/index.svelte';

  const groups = $derived([...new Set(app.types.map((tp) => tp.group_ || 'Other'))].sort());
  let typeMenuOpen = $state(false);
  let typeTriggerEl = $state<HTMLButtonElement | undefined>(undefined);
  let typeMenuTop = $state(0);
  let typeMenuLeft = $state(0);

  const typeLabel = $derived(
    !app.typeFilter
      ? t('sidebar.allTypes')
      : app.typeFilter.startsWith('__g__')
        ? `▶ ${app.typeFilter.slice(5) === 'Other' ? t('sidebar.otherGroup') : app.typeFilter.slice(5)}`
        : app.typeFilter
  );

  function toggleTypeMenu() {
    if (!typeMenuOpen && typeTriggerEl) {
      const rect = typeTriggerEl.getBoundingClientRect();
      typeMenuTop = Math.round(rect.bottom + 6);
      typeMenuLeft = Math.max(8, Math.min(window.innerWidth - 268, Math.round(rect.left)));
    }
    typeMenuOpen = !typeMenuOpen;
  }

  function selectTypeFilter(val: string) {
    app.typeFilter = val;
    typeMenuOpen = false;
    applyFilter();
  }

  $effect(() => {
    if (!typeMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        typeMenuOpen = false;
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  // Search mode toggle ('L' / 'E', long-press toggles auto-switch)
  let modePressTimer: ReturnType<typeof setTimeout> | undefined;
  let modeLongPressed = false;

  const modeLabel = $derived(app.searchMode === 'le' ? 'L' : 'E');
  const elMode = $derived(app.tab === 'words' && app.searchMode === 'el');
  const modeTitle = $derived(
    app.prefs.autoSearchLang
      ? t('sidebar.modeAuto', {
          dir: app.searchMode === 'le' ? t('sidebar.dirLE') : t('sidebar.dirEL'),
        })
      : t('sidebar.modeCurrent', {
          dir: app.searchMode === 'le' ? t('sidebar.dirLE') : t('sidebar.dirEL'),
        })
  );

  function onModePointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    modeLongPressed = false;
    clearTimeout(modePressTimer);
    modePressTimer = setTimeout(() => {
      modeLongPressed = true;
      setPref('autoSearchLang', !app.prefs.autoSearchLang);
    }, 450);
  }
  function onModePointerCancel() {
    clearTimeout(modePressTimer);
  }
  function onModeClick() {
    if (modeLongPressed) {
      modeLongPressed = false;
      return;
    }
    setSearchMode(app.searchMode === 'le' ? 'el' : 'le');
  }
</script>

<div class="hdr-search-ctl">
  {#if app.searchMode === 'le'}
    <div class="type-picker">
      <button
        type="button"
        class="btn btn-keycap type-icon-btn"
        class:btn-ic={!app.typeFilter}
        class:has-filter={!!app.typeFilter}
        class:open={typeMenuOpen}
        class:btn-active={!!app.typeFilter}
        aria-pressed={!!app.typeFilter}
        title={app.typeFilter ? typeLabel : t('sidebar.allTypes')}
        aria-label={t('sidebar.allTypes')}
        aria-haspopup="listbox"
        aria-expanded={typeMenuOpen}
        bind:this={typeTriggerEl}
        onclick={toggleTypeMenu}
      >
        {#if app.typeFilter}
          <span class="type-btn-text">{typeLabel}</span>
        {:else}
          <Icon name="types" size={16} />
        {/if}
      </button>
      {#if typeMenuOpen}
        <button
          type="button"
          class="type-backdrop"
          aria-label={t('app.close')}
          onclick={() => (typeMenuOpen = false)}
        ></button>
        <div
          class="type-menu"
          role="listbox"
          aria-label={t('sidebar.allTypes')}
          style="top: {typeMenuTop}px; left: {typeMenuLeft}px; max-height: calc(100vh - {typeMenuTop}px - 0.75rem);"
        >
          <button
            type="button"
            class="type-opt"
            class:on={app.typeFilter === ''}
            role="option"
            aria-selected={app.typeFilter === ''}
            onclick={() => selectTypeFilter('')}
          >
            {t('sidebar.allTypes')}
          </button>
          {#each groups as g}
            {@const groupVal = `__g__${g}`}
            {@const groupTitle = g === 'Other' ? t('sidebar.otherGroup') : g}
            <button
              type="button"
              class="type-opt type-group"
              class:on={app.typeFilter === groupVal}
              role="option"
              aria-selected={app.typeFilter === groupVal}
              onclick={() => selectTypeFilter(groupVal)}
            >
              <span class="type-arrow">▶</span>
              <span>{groupTitle}</span>
            </button>
            <div class="type-grid">
              {#each app.types.filter((tp) => (tp.group_ || 'Other') === g) as tp}
                <button
                  type="button"
                  class="type-opt type-item"
                  class:on={app.typeFilter === tp.name}
                  role="option"
                  aria-selected={app.typeFilter === tp.name}
                  onclick={() => selectTypeFilter(tp.name)}
                >
                  {tp.name}
                </button>
              {/each}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  <button
    type="button"
    class="btn btn-ic btn-keycap mode-btn"
    class:el={elMode}
    class:btn-active={app.prefs.autoSearchLang}
    aria-pressed={app.prefs.autoSearchLang}
    title={modeTitle}
    onpointerdown={onModePointerDown}
    onpointerup={onModePointerCancel}
    onpointercancel={onModePointerCancel}
    onpointerleave={onModePointerCancel}
    onclick={onModeClick}
  >
    {#if app.prefs.autoSearchLang}
      <span>A</span>
      <span class="mode-auto">{modeLabel}</span>
    {:else}
      <span>{modeLabel}</span>
    {/if}
  </button>
</div>

<style>
  .hdr-search-ctl {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    flex-shrink: 0;
  }
  .type-picker {
    position: relative;
    display: flex;
    flex-shrink: 0;
  }
  .type-icon-btn {
    position: relative;
  }
  .type-icon-btn.has-filter {
    width: auto;
    min-width: var(--kc-hdr-w);
    height: var(--kc-hdr-h);
    padding: 0 0.5rem;
    max-width: 112px;
  }
  .type-btn-text {
    font-size: var(--fs-xs);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .type-backdrop {
    position: fixed;
    inset: 0;
    background: transparent;
    border: none;
    padding: 0;
    z-index: 215;
    cursor: default;
  }
  .type-menu {
    position: fixed;
    width: 260px;
    max-width: calc(100vw - 16px);
    overflow-y: auto;
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-md);
    box-shadow: 0 8px 24px var(--shd-lg);
    padding: 0.35rem;
    z-index: 220;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .type-opt {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    width: 100%;
    text-align: left;
    background: transparent;
    border: none;
    border-radius: var(--r-sm);
    padding: 0.3rem 0.45rem;
    color: var(--text);
    font-family: inherit;
    font-size: var(--fs-xs);
    cursor: pointer;
    transition: background var(--tr-fast);
  }
  .type-opt:hover {
    background: var(--sb-hover);
  }
  .type-opt.on {
    background: var(--gold-g);
    color: var(--gold);
    font-weight: 600;
  }
  .type-group {
    font-weight: 700;
    color: var(--text2);
    margin-top: 0.2rem;
  }
  .type-arrow {
    font-size: 0.6em;
    opacity: 0.7;
  }
  .type-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    padding: 0.15rem 0.1rem 0.25rem;
  }
  .type-item {
    justify-content: center;
    padding: 0.28rem 0.3rem;
    border: 1px solid var(--border);
    font-size: var(--fs-xs);
  }
  .mode-btn {
    position: relative;
    font-size: var(--fs-md);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .mode-auto {
    position: absolute;
    top: 3px;
    right: 4px;
    font-size: var(--fs-label);
    line-height: 1;
    font-weight: 700;
    opacity: 0.85;
  }
  @media (max-width: 640px) {
    .hdr-search-ctl {
      margin-left: auto;
      gap: 4px;
    }
    .type-menu {
      left: var(--pad-x) !important;
      right: var(--pad-x);
      width: auto;
    }
    .type-opt {
      padding: 0.42rem 0.5rem;
      font-size: var(--fs-base);
    }
    .type-item {
      padding: 0.4rem 0.25rem;
    }
  }
  @media (max-width: 420px) {
    .hdr-search-ctl {
      gap: 3px;
    }
  }
</style>
