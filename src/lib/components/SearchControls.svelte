<script lang="ts">
  import {
    app,
    applyFilter,
    clearDefLangs,
    searchDefinitionsNow,
    setPref,
    setSearchMode,
    toggleDefLang,
  } from '../store.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../i18n/index.svelte';

  const groups = $derived([...new Set(app.types.map((tp) => tp.group_ || 'Other'))].sort());
  let typeMenuOpen = $state(false);
  let typeTriggerEl = $state<HTMLButtonElement | undefined>(undefined);
  let typeMenuTop = $state(0);
  let typeMenuLeft = $state(0);
  let typePressTimer: ReturnType<typeof setTimeout> | undefined;
  let typeLongPressed = false;

  // E→L search mode picker (FTS / LIKE / Keywords)
  type ElSearchKind = 'fts' | 'like' | 'keywords';
  let elMenuOpen = $state(false);
  let elTriggerEl = $state<HTMLButtonElement | undefined>(undefined);
  let elMenuTop = $state(0);
  let elMenuLeft = $state(0);

  const elKind = $derived<ElSearchKind>(
    app.prefs.elUseKeywords ? 'keywords' : app.prefs.elUseLike ? 'like' : 'fts'
  );
  const elKindLabel = $derived(
    elKind === 'keywords'
      ? t('sidebar.keywords')
      : elKind === 'like'
        ? t('sidebar.like')
        : t('sidebar.fts')
  );
  const elKindTitle = $derived(
    elKind === 'keywords'
      ? t('sidebar.keywordsTitle')
      : elKind === 'like'
        ? t('sidebar.likeTitle')
        : t('sidebar.ftsTitle')
  );

  function toggleElMenu() {
    if (!elMenuOpen && elTriggerEl) {
      const rect = elTriggerEl.getBoundingClientRect();
      elMenuTop = Math.round(rect.bottom + 6);
      elMenuLeft = Math.max(8, Math.min(window.innerWidth - 208, Math.round(rect.left)));
    }
    elMenuOpen = !elMenuOpen;
  }

  function selectElKind(kind: ElSearchKind) {
    setPref('elUseLike', kind === 'like');
    setPref('elUseKeywords', kind === 'keywords');
    elMenuOpen = false;
    if (app.elQuery) searchDefinitionsNow();
  }

  const typeLabel = $derived(
    !app.typeFilter
      ? t('sidebar.allTypes')
      : app.typeFilter.startsWith('__g__')
        ? `▶ ${app.typeFilter.slice(5) === 'Other' ? t('sidebar.otherGroup') : app.typeFilter.slice(5)}`
        : app.typeFilter
  );

  function onTypePointerDown(e: PointerEvent) {
    if (e.button !== 0 || !app.typeFilter) return;
    typeLongPressed = false;
    clearTimeout(typePressTimer);
    typePressTimer = setTimeout(() => {
      typeLongPressed = true;
      selectTypeFilter('');
    }, 450);
  }

  function onTypePointerCancel() {
    clearTimeout(typePressTimer);
  }

  function onTypeClick() {
    if (typeLongPressed) {
      typeLongPressed = false;
      return;
    }
    toggleTypeMenu();
  }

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
    if (!typeMenuOpen && !elMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        typeMenuOpen = false;
        elMenuOpen = false;
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  // Search mode toggle ('L' / active def language code or 'ALL', long-press toggles auto-switch)
  let modePressTimer: ReturnType<typeof setTimeout> | undefined;
  let modeLongPressed = false;

  const modeLabel = $derived.by(() => {
    if (app.searchMode === 'le') return 'L';
    if (app.prefs.defLangs.length === 1) return (app.prefs.defLangs[0] ?? 'ALL').toUpperCase();
    return 'ALL';
  });
  const modeCompactWide = $derived(app.searchMode === 'el' && modeLabel.length > 1);
  const elMode = $derived(app.tab === 'words' && app.searchMode === 'el');
  const activeDefLangLabel = $derived(
    app.prefs.defLangs.length === 0
      ? t('sidebar.allLangs')
      : app.prefs.defLangs.map((l) => l.toUpperCase()).join('+')
  );
  const modeTitle = $derived(
    app.prefs.autoSearchLang
      ? t('sidebar.modeAuto', {
          dir: app.searchMode === 'le' ? t('sidebar.dirLE') : `${activeDefLangLabel} → L`,
        })
      : t('sidebar.modeCurrent', {
          dir: app.searchMode === 'le' ? t('sidebar.dirLE') : `${activeDefLangLabel} → L`,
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
    typeMenuOpen = false;
    elMenuOpen = false;
    setSearchMode(app.searchMode === 'le' ? 'el' : 'le');
  }
</script>

<div class="hdr-search-ctl">
  {#if app.searchMode === 'le'}
    <div class="type-picker">
      <button
        type="button"
        class={[
          'btn btn-keycap type-icon-btn',
          {
            'btn-ic': !app.typeFilter,
            'has-filter': !!app.typeFilter,
            open: typeMenuOpen,
            'btn-active': !!app.typeFilter,
          },
        ]}
        aria-pressed={!!app.typeFilter}
        title={app.typeFilter ? typeLabel : t('sidebar.allTypes')}
        aria-label={t('sidebar.allTypes')}
        aria-haspopup="listbox"
        aria-expanded={typeMenuOpen}
        bind:this={typeTriggerEl}
        onpointerdown={onTypePointerDown}
        onpointerup={onTypePointerCancel}
        onpointercancel={onTypePointerCancel}
        onpointerleave={onTypePointerCancel}
        onclick={onTypeClick}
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
          style="top: {typeMenuTop}px; left: {typeMenuLeft}px; max-height: calc(100dvh - {typeMenuTop}px - 0.75rem);"
        >
          <button
            type="button"
            class={['type-opt', { on: app.typeFilter === '' }]}
            role="option"
            aria-selected={app.typeFilter === ''}
            onclick={() => selectTypeFilter('')}
          >
            {t('sidebar.allTypes')}
          </button>
          {#each groups as g}
            {const groupVal = $derived(`__g__${g}`)}
            {const groupTitle = $derived(g === 'Other' ? t('sidebar.otherGroup') : g)}
            <button
              type="button"
              class={['type-opt type-group', { on: app.typeFilter === groupVal }]}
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
                  class={['type-opt type-item', { on: app.typeFilter === tp.name }]}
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
  {:else}
    <div class="type-picker">
      <button
        type="button"
        class={[
          'btn btn-keycap type-icon-btn has-filter',
          { open: elMenuOpen, 'btn-active': elKind !== 'fts' },
        ]}
        aria-pressed={elKind !== 'fts'}
        title={elKindTitle}
        aria-label={elKindTitle}
        aria-haspopup="listbox"
        aria-expanded={elMenuOpen}
        bind:this={elTriggerEl}
        onclick={toggleElMenu}
      >
        <span class="type-btn-text">{elKindLabel}</span>
      </button>
      {#if elMenuOpen}
        <button
          type="button"
          class="type-backdrop"
          aria-label={t('app.close')}
          onclick={() => (elMenuOpen = false)}
        ></button>
        <div
          class="type-menu el-menu"
          role="listbox"
          aria-label={t('sidebar.modeCurrent', { dir: t('sidebar.dirEL') })}
          style="top: {elMenuTop}px; left: {elMenuLeft}px;"
        >
          <button
            type="button"
            class={['type-opt', { on: elKind === 'fts' }]}
            role="option"
            aria-selected={elKind === 'fts'}
            title={t('sidebar.ftsTitle')}
            onclick={() => selectElKind('fts')}
          >
            {t('sidebar.fts')}
          </button>
          <button
            type="button"
            class={['type-opt', { on: elKind === 'like' }]}
            role="option"
            aria-selected={elKind === 'like'}
            title={t('sidebar.likeTitle')}
            onclick={() => selectElKind('like')}
          >
            {t('sidebar.like')}
          </button>
          <button
            type="button"
            class={['type-opt', { on: elKind === 'keywords' }]}
            role="option"
            aria-selected={elKind === 'keywords'}
            title={t('sidebar.keywordsTitle')}
            onclick={() => selectElKind('keywords')}
          >
            {t('sidebar.keywords')}
          </button>
          {#if app.availableDefLangs.length > 1}
            <div class="el-menu-sep" role="separator"></div>
            <button
              type="button"
              class={['type-opt', { on: app.prefs.defLangs.length === 0 }]}
              role="option"
              aria-selected={app.prefs.defLangs.length === 0}
              onclick={() => {
                clearDefLangs();
                elMenuOpen = false;
              }}
            >
              {t('sidebar.allLangs')}
            </button>
            {#each app.availableDefLangs as code}
              <button
                type="button"
                class={['type-opt', { on: app.prefs.defLangs.includes(code) }]}
                role="option"
                aria-selected={app.prefs.defLangs.includes(code)}
                onclick={() => toggleDefLang(code)}
              >
                {code.toUpperCase()}
              </button>
            {/each}
          {/if}
        </div>
      {/if}
    </div>
  {/if}
  <button
    type="button"
    class={[
      'btn btn-ic btn-keycap mode-btn',
      {
        el: elMode,
        wide: modeCompactWide,
        'is-auto': app.prefs.autoSearchLang,
        'btn-active': app.prefs.autoSearchLang,
      },
    ]}
    aria-pressed={app.prefs.autoSearchLang}
    title={modeTitle}
    onpointerdown={onModePointerDown}
    onpointerup={onModePointerCancel}
    onpointercancel={onModePointerCancel}
    onpointerleave={onModePointerCancel}
    onclick={onModeClick}
  >
    <span class="mode-main">{modeLabel}</span>
    {#if app.prefs.autoSearchLang}
      <span class="mode-auto" aria-hidden="true">A</span>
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
    z-index: calc(var(--z-modal) + 5);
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
    z-index: calc(var(--z-modal) + 6);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .el-menu {
    width: 180px;
  }
  @media (min-width: 641px) {
    .type-menu {
      left: var(--pad-x) !important;
      width: calc(var(--sb-w, 252px) - var(--pad-x) * 2);
      max-width: calc(var(--sb-w, 252px) - var(--pad-x) * 2);
    }
    :global(body.sb-narrow) .type-item {
      padding: 0.24rem 0.12rem;
      font-size: var(--fs-label);
    }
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
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .mode-btn.wide {
    width: auto;
    min-width: var(--kc-hdr-w);
    padding: 0 0.45rem;
  }
  .mode-btn.is-auto {
    width: auto;
    min-width: var(--kc-hdr-w);
    padding-left: 0.45rem;
    padding-right: 0.9rem;
  }
  .mode-main {
    line-height: 1;
  }
  .el-menu-sep {
    height: 1px;
    background: var(--border);
    margin: 0.25rem 0.1rem;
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
