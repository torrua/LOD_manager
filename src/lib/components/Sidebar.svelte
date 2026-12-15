<script lang="ts">
  import {
    app,
    applyFilter,
    selectWord,
    selectEvent,
    setSearchMode,
    searchEnglishDebounced,
    searchEnglishNow,
    setPref,
    expandMobileList,
    autoCheckLoglanFallback,
  } from '../store.svelte';
  import ELResults from './ELResults.svelte';
  import Icon from './Icon.svelte';
  import { t, tUnit } from '../i18n/index.svelte';

  // ── Resize ────────────────────────────────────────────────────────────────
  let sbWidth = $state(parseInt(localStorage.getItem('sb-w') || '252'));
  let dragging = $state(false);
  function dragStart(e: MouseEvent) {
    dragging = true;
    const sx = e.clientX,
      sw = sbWidth;
    const mm = (e2: MouseEvent) => {
      sbWidth = Math.max(180, Math.min(480, sw + e2.clientX - sx));
    };
    const mu = () => {
      dragging = false;
      localStorage.setItem('sb-w', String(sbWidth));
      document.removeEventListener('mousemove', mm);
      document.removeEventListener('mouseup', mu);
    };
    document.addEventListener('mousemove', mm);
    document.addEventListener('mouseup', mu);
    e.preventDefault();
  }

  // ── Virtual scroll ────────────────────────────────────────────────────────
  const ROW_H = 28;
  let listEl = $state<HTMLElement | undefined>(undefined);
  let scrollTop = $state(0),
    clientH = $state(600);
  const vStart = $derived(Math.max(0, Math.floor(scrollTop / ROW_H) - 10));
  const vEnd = $derived(
    Math.min(app.filteredWords?.length ?? 0, Math.ceil((scrollTop + clientH) / ROW_H) + 10)
  );
  const topPad = $derived(vStart * ROW_H);
  const botPad = $derived(Math.max(0, ((app.filteredWords?.length ?? 0) - vEnd) * ROW_H));

  // Auto-scroll functionality removed

  const filteredEvents = $derived(
    (() => {
      const q = app.searchQ.trim().toLowerCase();
      if (!q) return app.events;
      return app.events.filter(
        (ev) =>
          ev.name.toLowerCase().includes(q) ||
          (ev.annotation && ev.annotation.toLowerCase().includes(q)) ||
          (ev.suffix && ev.suffix.toLowerCase().includes(q))
      );
    })()
  );

  // ── Keyboard nav ─────────────────────────────────────────────────────────
  function focusItem(absIdx: number) {
    if (!listEl) return;
    if (app.tab === 'words') {
      const itemTop = absIdx * ROW_H;
      if (itemTop < listEl.scrollTop) {
        listEl.scrollTop = itemTop;
      } else if (itemTop + ROW_H > listEl.scrollTop + clientH) {
        listEl.scrollTop = itemTop + ROW_H - clientH;
      }
    }
    requestAnimationFrame(() => {
      const el = listEl?.querySelector<HTMLElement>(`.si[data-idx="${absIdx}"]`);
      el?.focus();
    });
  }

  function searchKeydown(e: KeyboardEvent) {
    if (app.tab === 'events') {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        if (filteredEvents[0]) {
          selectEvent(filteredEvents[0].id);
          if (e.key === 'ArrowDown') focusItem(0);
        }
      }
      return;
    }
    if (app.searchMode === 'el') {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchEnglishNow();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (app.filteredWords[0]) {
        selectWord(app.filteredWords[0].id);
        focusItem(0);
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (app.filteredWords[0]) selectWord(app.filteredWords[0].id);
    }
  }
  function itemKeydown(e: KeyboardEvent, absIdx: number) {
    if (app.tab === 'events') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nxtEv = filteredEvents[absIdx + 1];
        if (nxtEv) {
          selectEvent(nxtEv.id);
          focusItem(absIdx + 1);
        }
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (absIdx === 0) document.getElementById('wsearch')?.focus();
        else {
          const prevEv = filteredEvents[absIdx - 1];
          if (prevEv) {
            selectEvent(prevEv.id);
            focusItem(absIdx - 1);
          }
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const curEv = filteredEvents[absIdx];
        if (curEv) selectEvent(curEv.id);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nxt = absIdx + 1;
      const nxtWord = app.filteredWords?.[nxt];
      if (nxt < (app.filteredWords?.length ?? 0) && nxtWord) {
        selectWord(nxtWord.id);
        focusItem(nxt);
      }
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (absIdx === 0) document.getElementById('wsearch')?.focus();
      else {
        const prevWord = app.filteredWords[absIdx - 1];
        if (prevWord) {
          selectWord(prevWord.id);
          focusItem(absIdx - 1);
        }
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const cur = app.filteredWords[absIdx];
      if (cur) selectWord(cur.id);
    }
  }
  // Auto-scroll functionality removed - list stays in place

  // ── Filter helpers ────────────────────────────────────────────────────────
  const groups = $derived([...new Set(app.types.map((tp) => tp.group_ || 'Other'))].sort());
  let typeMenuOpen = $state(false);
  let typeTriggerEl = $state<HTMLButtonElement | undefined>(undefined);
  let typeMenuTop = $state(0);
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
      typeMenuTop = Math.round(rect.bottom + 4);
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

  // Single toggle: shows CURRENT mode ('L' or 'E'), plus 'A' badge when auto-switch is enabled
  const modeLabel = $derived(app.searchMode === 'le' ? 'L' : 'E');
  const modeTitle = $derived(
    app.prefs.autoSearchLang
      ? t('sidebar.modeAuto', {
          dir: app.searchMode === 'le' ? t('sidebar.dirLE') : t('sidebar.dirEL'),
        })
      : t('sidebar.modeCurrent', {
          dir: app.searchMode === 'le' ? t('sidebar.dirLE') : t('sidebar.dirEL'),
        })
  );
  const elMode = $derived(app.tab === 'words' && app.searchMode === 'el');
  function toggleMode() {
    setSearchMode(app.searchMode === 'le' ? 'el' : 'le');
  }

  let collapsedRowH = $state(44);

  $effect(() => {
    if (!app.mobileListCollapsed || !listEl) {
      collapsedRowH = 44;
      return;
    }
    const targetId = app.tab === 'words' ? app.curWord?.id : app.curEvent?.id;
    if (!targetId) return;
    requestAnimationFrame(() => {
      const sel = listEl?.querySelector<HTMLElement>('.si.on, .el-row.on');
      if (sel) {
        collapsedRowH = Math.max(44, sel.offsetHeight);
        sel.scrollIntoView({ block: 'start' });
      }
    });
  });

  function clearFilters() {
    app.searchQ = '';
    app.typeFilter = '';
    applyFilter();
  }
  function clearSearch() {
    expandMobileList();
    if (elMode) searchEnglishDebounced('');
    else {
      app.searchQ = '';
      applyFilter();
    }
  }

  // Status line below search field — plain derived string, not a derived function.
  const statusLine = $derived(
    (() => {
      if (app.tab !== 'words') return '';
      if (app.searchMode === 'el') {
        if (app.elSearching) return t('sidebar.searching');
        if (app.elQuery.trim() && app.elResults.length > 0) {
          const n = app.elResults.length;
          return t('sidebar.elCount', {
            count: n,
            plus: n >= 300 ? '+' : '',
            word: tUnit('sidebar.word', n),
          });
        }
        return '';
      }
      // L→E
      const filteredCount = app.filteredWords?.length ?? 0,
        totalCount = app.words?.length ?? 0;
      const active = app.searchQ.trim() || app.typeFilter;
      if (active && filteredCount < totalCount) return `${filteredCount} / ${totalCount}`;
      return totalCount > 0 ? totalCount.toLocaleString() : '';
    })()
  );

  const hasQuery = $derived(elMode ? !!app.elQuery : !!app.searchQ);
  const searchVal = $derived(elMode ? app.elQuery : app.searchQ);
  const placeholder = $derived(
    app.tab !== 'words'
      ? t('sidebar.searchEvents')
      : app.searchMode === 'el'
        ? t('sidebar.searchEnglish')
        : t('sidebar.searchPrefix')
  );

  function handleInput(v: string) {
    expandMobileList();
    if (elMode) searchEnglishDebounced(v);
    else {
      app.searchQ = v;
      applyFilter();
      autoCheckLoglanFallback(v);
    }
  }
</script>

<aside
  class="sb"
  class:mob-collapsed={app.mobileListCollapsed}
  style="width:{sbWidth}px;--sb-w:{sbWidth}px"
>
  <!-- Filter area -->
  {#if app.tab === 'words' || app.tab === 'events'}
    <div class="sb-filter">
      <!-- Search row: input + mode toggle button -->
      <div class="search-row">
        <div class="search-wrap">
          <input
            id="wsearch"
            type="text"
            class="sb-fi"
            {placeholder}
            autocomplete="off"
            value={searchVal}
            onfocus={() => expandMobileList()}
            onpointerdown={() => expandMobileList()}
            oninput={(e) => handleInput((e.target as HTMLInputElement).value)}
            onkeydown={searchKeydown}
          />
          {#if hasQuery}
            <button class="fi-clr" onclick={clearSearch} title={t('sidebar.clear')}>
              <Icon name="close" size={14} />
            </button>
          {/if}
        </div>

        <!-- Compact type filter & mode toggle, right of input, only for Words tab -->
        {#if app.tab === 'words'}
          {#if app.searchMode === 'le'}
            <div class="type-picker">
              <button
                type="button"
                class="type-icon-btn"
                class:open={typeMenuOpen}
                class:active={!!app.typeFilter}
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
                  <Icon name="types" size={14} />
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
                  style="top: {typeMenuTop}px; max-height: calc(100vh - {typeMenuTop}px - 0.75rem);"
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
          <button class="mode-btn" class:el={elMode} title={modeTitle} onclick={toggleMode}>
            <span>{modeLabel}</span>
            {#if app.prefs.autoSearchLang}<span class="mode-auto">A</span>{/if}
          </button>
        {/if}
      </div>

      <!-- E→L sub-filters: FTS vs LIKE vs Keywords — shown below search in EL mode -->
      {#if app.tab === 'words' && elMode}
        <div class="filter-row el-filters">
          <button
            class="el-filter-btn"
            class:el-filter-on={!app.prefs.elUseKeywords && !app.prefs.elUseLike}
            onclick={() => {
              setPref('elUseKeywords', false);
              setPref('elUseLike', false);
              if (app.elQuery) searchEnglishNow();
            }}
            title={t('sidebar.ftsTitle')}
          >
            {t('sidebar.fts')}
          </button>
          <button
            class="el-filter-btn"
            class:el-filter-on={app.prefs.elUseLike}
            onclick={() => {
              setPref('elUseLike', true);
              setPref('elUseKeywords', false);
              if (app.elQuery) searchEnglishNow();
            }}
            title={t('sidebar.likeTitle')}
          >
            {t('sidebar.like')}
          </button>
          <button
            class="el-filter-btn"
            class:el-filter-on={app.prefs.elUseKeywords}
            onclick={() => {
              setPref('elUseKeywords', true);
              setPref('elUseLike', false);
              if (app.elQuery) searchEnglishNow();
            }}
            title={t('sidebar.keywordsTitle')}
          >
            {t('sidebar.keywords')}
          </button>
        </div>
      {/if}

      <!-- Status line: word count / result count — always outside the field -->
      {#if app.tab === 'words'}
        <div class="status-line">
          {#if statusLine}
            <span class="status-count">{statusLine}</span>
          {/if}
          {#if elMode && !app.elFtsReady && app.dbOpen}
            <span class="fts-warn" title={t('sidebar.ftsNotReadyTitle')}>
              {t('sidebar.likeModeWarn')}
            </span>
          {/if}
          {#if app.typeFilter && app.searchMode === 'le'}
            <button class="clr-all" onclick={clearFilters}>{t('sidebar.clearAll')}</button>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  <!-- List — scrollbar on the LEFT via direction:rtl trick -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="sb-list"
    id="sb-list"
    bind:this={listEl}
    bind:clientHeight={clientH}
    style={app.mobileListCollapsed ? `--mob-row-h: ${collapsedRowH}px;` : undefined}
    onwheel={() => {
      if (app.mobileListCollapsed) expandMobileList();
    }}
    ontouchmove={() => {
      if (app.mobileListCollapsed) expandMobileList();
    }}
    onscroll={(e) => (scrollTop = (e.currentTarget as HTMLElement).scrollTop)}
  >
    <!-- inner wrapper restores LTR for content -->
    <div class="sb-list-inner">
      {#if app.tab === 'words'}
        {#if app.searchMode === 'el'}
          <ELResults />
        {:else if !app.filteredWords || app.filteredWords.length === 0}
          <div class="empty">{t('sidebar.noWords')}</div>
        {:else}
          <div style="height:{topPad}px;flex-shrink:0"></div>
          {#each app.filteredWords.slice(vStart, vEnd) as w, i (w.id)}
            <div
              class="si"
              data-idx={vStart + i}
              style="height:{ROW_H}px"
              class:on={app.curWord?.id === w.id || app.loadingWordId === w.id}
              class:loading={app.loadingWordId === w.id}
              role="button"
              tabindex="0"
              onclick={(e) => {
                e.preventDefault();
                selectWord(w.id);
              }}
              onkeydown={(e) => itemKeydown(e, vStart + i)}
            >
              <span class="sn">{w.name}</span>
              {#if app.prefs.showTypeTag && w.type_name}
                <span class="st">{w.type_name}</span>
              {/if}
              {#if app.prefs.showDefCount && w.def_count > 0}
                <span class="sdc">{w.def_count}</span>
              {/if}
            </div>
          {/each}
          <div style="height:{botPad}px;flex-shrink:0"></div>
        {/if}
      {:else if app.tab === 'events'}
        {#each filteredEvents as ev, i (ev.id)}
          <div
            class="si"
            data-idx={i}
            style="height:{ROW_H}px"
            class:on={app.curEvent?.id === ev.id}
            role="button"
            tabindex="0"
            onclick={(e) => {
              e.preventDefault();
              selectEvent(ev.id);
            }}
            onkeydown={(e) => itemKeydown(e, i)}
          >
            <span class="sn">{ev.name}</span>
          </div>
        {:else}
          <div class="empty">{t('sidebar.noEvents')}</div>
        {/each}
      {:else if app.tab === 'types' || app.tab === 'authors'}
        <div class="sb-redirect">
          <Icon name={app.tab} size={20} />
          <span>{app.tab === 'types' ? t('tab.types') : t('tab.authors')}</span>
        </div>
      {/if}
    </div>
    <!-- /sb-list-inner -->
  </div>

  <!-- Resize handle — far right, doesn't touch scrollbar -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="sb-resize"
    class:drag={dragging}
    onmousedown={dragStart}
    role="separator"
    aria-label={t('sidebar.resizeSidebar')}
    aria-orientation="vertical"
  ></div>
</aside>

<style>
  /* ── Shell ────────────────────────────────────────────────────────────────── */
  .sb {
    height: 100%;
    background: var(--sb-bg);
    border-right: 1px solid var(--sb-border);
    display: flex;
    flex-direction: column;
    position: relative;
    flex-shrink: 0;
    min-width: 180px;
    max-width: 480px;
  }
  @media (max-width: 640px) {
    .sb {
      width: 100% !important;
      min-width: 100%;
      max-width: 100%;
      border-right: none;
      height: 100%;
    }
  }

  /* Resize handle — right edge, thin, z above scrollbar */
  .sb-resize {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 3px;
    cursor: col-resize;
    z-index: 30;
    transition: background 140ms;
  }
  .sb-resize:hover,
  .drag {
    background: rgba(106, 170, 112, 0.45);
  }
  @media (max-width: 640px) {
    .sb-resize {
      display: none;
    }
  }

  /* ── Filter area ─────────────────────────────────────────────────────────── */
  .sb-filter {
    padding: 0.28rem 0.32rem 0.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
    flex-shrink: 0;
    background: var(--sb-bg); /* always opaque — list can't show through */
    position: relative; /* stacking context above the list */
    z-index: 2;
  }

  .filter-row {
    display: flex;
    align-items: center;
    gap: 0.2rem;
  }
  .type-picker {
    position: relative;
    flex-shrink: 0;
    display: flex;
  }
  .type-icon-btn {
    flex-shrink: 0;
    min-width: 28px;
    height: 28px;
    padding: 0 0.35rem;
    border-radius: 4px;
    border: 1px solid var(--inp-border);
    background: var(--inp-bg);
    color: var(--sb-text2);
    font-family: inherit;
    font-size: 0.6rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 140ms;
    display: flex;
    align-items: center;
    justify-content: center;
    max-width: 86px;
    -webkit-tap-highlight-color: transparent;
  }
  .type-icon-btn:hover,
  .type-icon-btn.open {
    background: var(--sb-hover);
    color: var(--sb-text);
    border-color: var(--gold-d);
  }
  .type-icon-btn.active {
    background: var(--gold-g);
    border-color: var(--gold-d);
    color: var(--gold);
  }
  .type-btn-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (max-width: 640px) {
    .type-icon-btn {
      min-width: 36px;
      height: 36px;
      padding: 0 0.45rem;
      font-size: 0.72rem;
      max-width: 100px;
    }
  }
  .type-backdrop {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    border: none;
    z-index: 205;
    cursor: default;
  }
  .type-menu {
    position: fixed;
    left: 0.42rem;
    width: calc(var(--sb-w, 252px) - 0.84rem);
    overflow-y: auto;
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-md);
    box-shadow: 0 8px 24px var(--shd-lg);
    padding: 0.35rem;
    z-index: 210;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .type-opt {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    width: 100%;
    text-align: left;
    background: transparent;
    border: none;
    border-radius: var(--r-sm);
    padding: 0.3rem 0.45rem;
    color: var(--text);
    font-family: inherit;
    font-size: 0.68rem;
    cursor: pointer;
    transition:
      background 100ms,
      color 100ms;
    -webkit-tap-highlight-color: transparent;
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
    margin-top: 0.25rem;
    padding-top: 0.35rem;
    border-top: 1px solid var(--border);
    color: var(--text2);
    font-weight: 700;
    font-size: 0.62rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .type-arrow {
    font-size: 0.5rem;
    opacity: 0.8;
  }
  .type-item {
    justify-content: center;
    text-align: center;
    padding: 0.28rem 0.3rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .type-item:hover {
    border-color: var(--gold-d);
  }
  .type-item.on {
    border-color: var(--gold-d);
  }
  .type-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    padding: 0.15rem 0.1rem 0.25rem;
  }
  @media (max-width: 640px) {
    .type-menu {
      left: 0.5rem;
      right: 0.5rem;
      width: auto;
    }
    .type-opt {
      padding: 0.42rem 0.5rem;
      font-size: 0.78rem;
    }
    .type-group {
      font-size: 0.68rem;
    }
    .type-item {
      padding: 0.4rem 0.25rem;
    }
  }

  /* Search row: input + mode toggle */
  .search-row {
    display: flex;
    align-items: center;
    gap: 0.22rem;
  }
  .search-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
  }
  .sb-fi {
    width: 100%;
    height: 28px;
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    color: var(--sb-text);
    padding: 0 1.6rem 0 0.42rem;
    border-radius: var(--r-md);
    font-family: inherit;
    font-size: 0.68rem;
    outline: none;
    -webkit-appearance: none;
    appearance: none;
  }
  .sb-fi:focus {
    border-color: var(--gold-d);
  }
  .sb-fi::placeholder {
    color: var(--sb-text2);
    font-size: 0.64rem;
  }
  @media (max-width: 640px) {
    .sb-fi {
      font-size: 1rem;
      height: 36px;
    }
  }
  .fi-clr {
    position: absolute;
    right: 0.3rem;
    width: 18px;
    height: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    color: var(--sb-text2);
    cursor: pointer;
    font-size: 0.7rem;
  }
  .fi-clr:hover {
    color: var(--text);
  }

  /* Mode toggle button — compact square right of input */
  .mode-btn {
    position: relative;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    border-radius: 4px;
    border: 1px solid var(--inp-border);
    background: var(--inp-bg);
    color: var(--sb-text2);
    font-family: inherit;
    font-size: 0.62rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    cursor: pointer;
    transition: all 140ms;
    display: flex;
    align-items: center;
    justify-content: center;
    -webkit-tap-highlight-color: transparent;
  }
  .mode-btn:hover {
    background: var(--sb-hover);
    color: var(--sb-text);
    border-color: var(--gold-d);
  }
  /* When in E→L mode, button shows "L" and is tinted */
  .mode-btn.el {
    background: var(--gold-g);
    border-color: var(--gold-d);
    color: var(--gold);
  }
  .mode-auto {
    position: absolute;
    top: 1px;
    right: 2px;
    font-size: 0.45rem;
    line-height: 1;
    font-weight: 700;
    opacity: 0.85;
  }
  @media (max-width: 640px) {
    .mode-btn {
      width: 36px;
      height: 36px;
      font-size: 1rem;
    }
    .mode-auto {
      font-size: 0.55rem;
      top: 2px;
      right: 3px;
    }
  }

  /* E→L sub-filter row (FTS / Keywords) */
  .el-filters {
    gap: 0.25rem;
  }
  .el-filter-btn {
    flex: 1;
    height: 22px;
    border-radius: var(--r-sm);
    border: 1px solid var(--inp-border);
    background: var(--inp-bg);
    color: var(--sb-text2);
    font-family: inherit;
    font-size: 0.54rem;
    font-weight: 600;
    letter-spacing: 0.02em;
    cursor: pointer;
    transition: all 140ms;
    -webkit-tap-highlight-color: transparent;
    padding: 0 0.2rem;
  }
  .el-filter-btn:hover {
    border-color: var(--gold-d);
    color: var(--sb-text);
  }
  .el-filter-btn.el-filter-on {
    background: var(--gold-g);
    border-color: var(--gold-d);
    color: var(--gold);
  }
  @media (max-width: 640px) {
    .el-filter-btn {
      height: 28px;
      font-size: 0.62rem;
      padding: 0 0.3rem;
    }
  }

  /* Status line */
  .status-line {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    height: 16px;
    padding: 0 0.1rem;
    flex-shrink: 0;
    /* already inside .sb-filter which is opaque */
  }
  .status-count {
    font-size: 0.58rem;
    color: var(--sb-text2);
    letter-spacing: 0.03em;
  }
  .fts-warn {
    font-size: 0.54rem;
    color: var(--red, var(--red));
    cursor: help;
  }
  .clr-all {
    margin-left: auto;
    font-size: 0.52rem;
    color: var(--text3);
    background: none;
    border: none;
    cursor: pointer;
    padding: 0;
    font-family: inherit;
  }
  .clr-all:hover {
    color: var(--red);
  }

  /* ── List ─────────────────────────────────────────────────────────────────── */
  /* Resize handle is 3px wide at right:0.
     Scrollbar sits just left of it: we reserve 8px on the right so they never overlap. */
  .sb-list {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    scrollbar-width: thin;
    scrollbar-color: var(--sb-border) transparent;
    /* NO padding-right: items fill full width so highlight reaches edge */
    /* Prevent scroll on focus */
    scroll-behavior: auto;
  }
  .sb-list::-webkit-scrollbar {
    width: 5px;
  }
  .sb-list::-webkit-scrollbar-track {
    background: transparent;
  }
  .sb-list::-webkit-scrollbar-thumb {
    background: var(--sb-border);
    border-radius: 3px;
  }

  /* Inner wrapper: no extra padding needed now */
  .sb-list-inner {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  /* ── List items ──────────────────────────────────────────────────────────── */
  .si {
    display: flex;
    align-items: center;
    gap: 0.22rem;
    /* right: 6px clears 4px scrollbar + 2px visual gap */
    padding: 0 6px 0 6px;
    cursor: pointer;
    border-left: 2px solid transparent;
    transition:
      background 100ms,
      border-color 100ms;
    outline: none;
    flex-shrink: 0;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    /* Prevent scroll on focus */
    scroll-margin: 0;
    scroll-padding: 0;
  }
  .si:hover,
  .si:focus {
    background: var(--sb-hover);
  }
  .si.on {
    background: var(--gold-g);
    border-left-color: var(--gold);
  }
  .si.loading {
    background: var(--sb-hover);
    border-left-color: var(--gold);
    animation: si-pulse 0.9s ease-in-out infinite alternate;
    pointer-events: none;
  }
  @keyframes si-pulse {
    from {
      opacity: 1;
    }
    to {
      opacity: 0.5;
    }
  }
  .sn {
    font-size: 0.73rem;
    font-weight: 500;
    color: var(--sb-text);
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .si.on .sn {
    color: var(--gold);
  }
  .st {
    font-size: 0.5rem;
    color: var(--sb-text2);
    background: rgba(128, 128, 128, 0.1);
    padding: 2px 5px;
    border-radius: var(--r-sm);
    flex-shrink: 0;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: center;
  }
  .sdc {
    font-size: 0.5rem;
    color: var(--blue);
    background: rgba(106, 154, 200, 0.1);
    padding: 2px 5px;
    border-radius: var(--r-sm);
    flex-shrink: 0;
    min-width: 16px;
    text-align: center;
  }
  @media (max-width: 640px) {
    .sb.mob-collapsed {
      height: auto;
    }
    .sb.mob-collapsed .sb-list {
      flex: 0 0 auto;
      overflow-y: auto;
      scrollbar-width: none;
      max-height: var(--mob-row-h, 44px);
      padding: 0;
    }
    .sb.mob-collapsed .sb-list::-webkit-scrollbar {
      display: none;
    }
    .si {
      height: 44px !important;
    }
    .sn {
      font-size: 1rem;
    }
    .st {
      font-size: 0.65rem;
      padding: 4px 8px;
      border-radius: var(--r-md);
    }
    .sdc {
      font-size: 0.65rem;
      padding: 4px 8px;
      border-radius: var(--r-md);
      min-width: 20px;
    }
  }

  .empty {
    padding: 1.2rem 0.5rem;
    font-size: 0.68rem;
    color: var(--sb-text2);
    text-align: center;
  }
  .sb-redirect {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.65rem;
    color: var(--sb-text2);
    padding: 1rem;
    opacity: 0.5;
  }
</style>
