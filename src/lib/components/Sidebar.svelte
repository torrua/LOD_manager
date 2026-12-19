<script lang="ts">
  import {
    app,
    applyFilter,
    selectWord,
    selectEvent,
    getActiveEvent,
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

  // ── Virtual scroll & Calendar Reticle ─────────────────────────────────────
  let isCompact = $state(
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 640px)').matches : false
  );
  $effect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const onChange = (e: MediaQueryListEvent) => {
      isCompact = e.matches;
    };
    isCompact = mq.matches;
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  });
  const rowH = $derived(isCompact ? 44 : 28);
  const RETICLE_TOP = 4;
  let listEl = $state<HTMLElement | undefined>(undefined);
  let scrollTop = $state(0),
    clientH = $state(600),
    listClientW = $state(0);
  const showReticle = $derived(
    app.tab === 'words' && app.searchMode === 'le' && (app.filteredWords?.length ?? 0) > 0
  );
  const vStart = $derived(Math.max(0, Math.floor(scrollTop / rowH) - 10));
  const vEnd = $derived(
    Math.min(app.filteredWords?.length ?? 0, Math.ceil((scrollTop + clientH) / rowH) + 10)
  );
  const topPad = $derived(vStart * rowH);
  const botPad = $derived(Math.max(0, ((app.filteredWords?.length ?? 0) - vEnd) * rowH));
  const tailPad = $derived(showReticle ? Math.max(0, clientH - RETICLE_TOP - rowH) : 0);

  let reticleIdx = $state(0);
  let isScrolling = $state(false);
  let lastTickIdx = 0;
  let lastTickAt = 0;
  let scrollSelectTimer: ReturnType<typeof setTimeout> | undefined;
  let scrollHoverTimer: ReturnType<typeof setTimeout> | undefined;
  let snapTimer: ReturnType<typeof setTimeout> | undefined;
  let snapFinishTimer: ReturnType<typeof setTimeout> | undefined;
  let suppressTimer: ReturnType<typeof setTimeout> | undefined;
  let isTouching = false;
  let isPointerDown = false;
  let prevRowH = 0;
  let suppressAutoSelect = false;
  let suppressTargetTop = 0;
  let suppressTargetIdx = 0;
  let isFlyingToReticle = $state(false);

  type TgWindow = Window & {
    Telegram?: { WebApp?: { HapticFeedback?: { selectionChanged?: () => void } } };
  };

  let modePressTimer: ReturnType<typeof setTimeout> | undefined;
  let modeLongPressed = false;
  function onModePointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    modeLongPressed = false;
    clearTimeout(modePressTimer);
    modePressTimer = setTimeout(() => {
      modeLongPressed = true;
      hapticTick();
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
    toggleMode();
  }

  function hapticTick() {
    const now = performance.now();
    if (now - lastTickAt < 30) return;
    lastTickAt = now;
    try {
      (window as TgWindow).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
    } catch {
      // ignore unsupported environments
    }
    try {
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
        .userActivation;
      if (!ua || ua.hasBeenActive) navigator.vibrate?.(5);
    } catch {
      // ignore unsupported environments
    }
  }

  function scrollRowIntoReticle(absIdx: number, smooth: boolean) {
    if (!listEl || !showReticle) return;
    clearTimeout(scrollSelectTimer);
    clearTimeout(snapTimer);
    clearTimeout(suppressTimer);
    const targetTop = absIdx * rowH;
    suppressTargetTop = targetTop;
    suppressTargetIdx = absIdx;
    suppressAutoSelect = true;
    lastTickIdx = absIdx;
    const farFromReticle = smooth && Math.abs(listEl.scrollTop - targetTop) > rowH * 0.4;
    isFlyingToReticle = farFromReticle;
    reticleIdx = farFromReticle ? -1 : absIdx;
    if (!smooth) scrollTop = targetTop;
    listEl.scrollTo({ top: targetTop, behavior: smooth ? 'smooth' : 'auto' });
    suppressTimer = setTimeout(
      () => {
        suppressAutoSelect = false;
        isFlyingToReticle = false;
        reticleIdx = absIdx;
      },
      smooth ? 1000 : 60
    );
  }

  function scheduleSnapToReticle(delay = 120) {
    clearTimeout(snapTimer);
    clearTimeout(snapFinishTimer);
    if (!showReticle || !listEl || isTouching || isPointerDown || app.mobileListCollapsed) return;
    snapTimer = setTimeout(() => {
      if (
        !listEl ||
        !showReticle ||
        isTouching ||
        isPointerDown ||
        suppressAutoSelect ||
        isFlyingToReticle
      ) {
        return;
      }
      const words = app.filteredWords;
      if (!words || words.length === 0) return;
      const top = listEl.scrollTop;
      const idx = Math.max(0, Math.min(words.length - 1, Math.round(top / rowH)));
      const targetTop = idx * rowH;
      const diff = Math.abs(top - targetTop);
      if (diff <= 0.5) return;
      reticleIdx = idx;
      if (diff <= 3) {
        scrollTop = targetTop;
        listEl.scrollTop = targetTop;
      } else {
        listEl.scrollTo({ top: targetTop, behavior: 'smooth' });
        snapFinishTimer = setTimeout(() => {
          if (!listEl || isTouching || isPointerDown || suppressAutoSelect) return;
          const curDiff = Math.abs(listEl.scrollTop - targetTop);
          if (curDiff > 0.5 && curDiff <= rowH * 0.5) {
            scrollTop = targetTop;
            listEl.scrollTop = targetTop;
          }
        }, 220);
      }
    }, delay);
  }

  $effect(() => {
    const h = rowH;
    if (prevRowH === 0 || h === prevRowH) {
      prevRowH = h;
      return;
    }
    prevRowH = h;
    if (!listEl || !showReticle || app.mobileListCollapsed) return;
    const len = app.filteredWords?.length ?? 0;
    if (len === 0) return;
    const idx = Math.max(0, Math.min(len - 1, reticleIdx));
    const targetTop = idx * h;
    scrollTop = targetTop;
    listEl.scrollTop = targetTop;
  });

  $effect(() => {
    const onPointerRelease = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      scheduleSnapToReticle(40);
    };
    window.addEventListener('pointerup', onPointerRelease);
    window.addEventListener('pointercancel', onPointerRelease);
    return () => {
      window.removeEventListener('pointerup', onPointerRelease);
      window.removeEventListener('pointercancel', onPointerRelease);
    };
  });

  function onListWheel(e: WheelEvent) {
    if (app.mobileListCollapsed) expandMobileList();
    if (!showReticle || !listEl || e.ctrlKey) return;
    clearTimeout(snapTimer);
    clearTimeout(suppressTimer);
    suppressAutoSelect = false;
    isFlyingToReticle = false;
    // Discrete mouse wheel notch (deltaMode=1 lines, or |deltaY| >= 50px): step exactly 3 rows
    if (e.deltaMode === 1 || Math.abs(e.deltaY) >= 50) {
      e.preventDefault();
      const dir = Math.sign(e.deltaY);
      if (dir === 0) return;
      const maxIdx = Math.max(0, (app.filteredWords?.length ?? 1) - 1);
      const curIdx = Math.round(listEl.scrollTop / rowH);
      const nextIdx = Math.max(0, Math.min(maxIdx, curIdx + dir * 3));
      scrollTop = nextIdx * rowH;
      reticleIdx = nextIdx;
      listEl.scrollTop = nextIdx * rowH;
    }
  }

  function onListScroll(e: Event) {
    const top = (e.currentTarget as HTMLElement).scrollTop;
    scrollTop = top;
    isScrolling = true;
    clearTimeout(scrollHoverTimer);
    scrollHoverTimer = setTimeout(() => {
      isScrolling = false;
    }, 120);
    if (!showReticle || app.mobileListCollapsed) return;
    const words = app.filteredWords;
    if (!words || words.length === 0) return;
    if (suppressAutoSelect) {
      if (isFlyingToReticle && Math.abs(top - suppressTargetTop) <= rowH * 0.4) {
        isFlyingToReticle = false;
        reticleIdx = suppressTargetIdx;
      }
      if (Math.abs(top - suppressTargetTop) <= 1) {
        clearTimeout(suppressTimer);
        suppressAutoSelect = false;
        isFlyingToReticle = false;
        reticleIdx = suppressTargetIdx;
      }
      return;
    }
    const idx = Math.max(0, Math.min(words.length - 1, Math.round(top / rowH)));
    reticleIdx = idx;
    if (idx !== lastTickIdx) {
      lastTickIdx = idx;
      hapticTick();
    }
    scheduleSnapToReticle();
    if (!app.prefs.autoOpenOnScroll) return;
    clearTimeout(scrollSelectTimer);
    scrollSelectTimer = setTimeout(() => {
      const w = app.filteredWords[idx];
      if (w && app.curWord?.id !== w.id && app.loadingWordId !== w.id) {
        selectWord(w.id);
      }
    }, 260);
  }

  $effect(() => {
    // Keep reticle index in bounds when filteredWords changes
    const len = app.filteredWords?.length ?? 0;
    if (len === 0) {
      reticleIdx = 0;
      lastTickIdx = 0;
    } else if (reticleIdx >= len) {
      reticleIdx = 0;
      lastTickIdx = 0;
    }
  });

  $effect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !showReticle || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (typeMenuOpen || app.toolsOpen || document.querySelector('[role="dialog"]')) return;
      const words = app.filteredWords;
      if (!words || words.length === 0) return;
      e.preventDefault();
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(words.length - 1, reticleIdx + dir));
      const nextWord = words[nextIdx];
      if (!nextWord) return;
      scrollRowIntoReticle(nextIdx, false);
      hapticTick();
      if (app.curWord?.id !== nextWord.id && app.loadingWordId !== nextWord.id) {
        selectWord(nextWord.id);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      clearTimeout(scrollSelectTimer);
      clearTimeout(scrollHoverTimer);
      clearTimeout(suppressTimer);
    };
  });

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
      if (showReticle) {
        scrollRowIntoReticle(absIdx, false);
        hapticTick();
      } else {
        const itemTop = absIdx * rowH;
        if (itemTop < listEl.scrollTop) {
          listEl.scrollTop = itemTop;
        } else if (itemTop + rowH > listEl.scrollTop + clientH) {
          listEl.scrollTop = itemTop + rowH - clientH;
        }
      }
    }
    requestAnimationFrame(() => {
      const el = listEl?.querySelector<HTMLElement>(`.si[data-idx="${absIdx}"]`);
      el?.focus({ preventScroll: true });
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
      if (showReticle && app.tab === 'words') {
        const idx = app.filteredWords.findIndex((w) => w.id === targetId);
        if (idx >= 0) {
          collapsedRowH = rowH;
          scrollRowIntoReticle(idx, false);
          return;
        }
      }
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
      const countText =
        active && filteredCount < totalCount
          ? `${filteredCount} / ${totalCount}`
          : totalCount > 0
            ? totalCount.toLocaleString()
            : '';
      if (!countText) return '';
      const ev = getActiveEvent();
      const evLabel = ev?.suffix || ev?.annotation || ev?.name || '';
      return evLabel ? `${evLabel}: ${countText}` : countText;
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
                class="type-icon-btn btn-keycap"
                class:open={typeMenuOpen}
                class:active={!!app.typeFilter}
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
          <button
            class="mode-btn btn-keycap"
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
        {/if}
      </div>

      <!-- E→L sub-filters: FTS vs LIKE vs Keywords — shown below search in EL mode -->
      {#if app.tab === 'words' && elMode}
        <div class="filter-row el-filters">
          <button
            class="el-filter-btn btn-keycap"
            class:btn-active={!app.prefs.elUseKeywords && !app.prefs.elUseLike}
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
            class="el-filter-btn btn-keycap"
            class:btn-active={app.prefs.elUseLike}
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
            class="el-filter-btn btn-keycap"
            class:btn-active={app.prefs.elUseKeywords}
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
            {@const activeEvent = getActiveEvent()}
            <span
              class="status-count"
              title={activeEvent ? t('app.filteredTo', { name: activeEvent.name }) : undefined}
            >
              {statusLine}
            </span>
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

  <!-- List wrapper: hosts non-scrolling absolute reticle aligned to #sb-list clientWidth -->
  <div class="sb-list-wrap">
    {#if showReticle && listClientW > 4}
      <div class="sb-reticle-bg" style="height:{rowH}px" aria-hidden="true"></div>
      <div class="sb-reticle" style="height:{rowH}px" aria-hidden="true"></div>
    {/if}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="sb-list"
      class:sb-list--reticle={showReticle}
      class:sb-list--auto-open={app.prefs.autoOpenOnScroll}
      class:sb-list--flying={isFlyingToReticle}
      class:sb-list--scrolling={isScrolling}
      id="sb-list"
      bind:this={listEl}
      bind:clientHeight={clientH}
      bind:clientWidth={listClientW}
      style={app.mobileListCollapsed ? `--mob-row-h: ${collapsedRowH}px;` : undefined}
      onwheel={onListWheel}
      onmousemove={() => {
        if (isScrolling) isScrolling = false;
      }}
      onpointerdown={() => {
        isPointerDown = true;
        clearTimeout(snapTimer);
        clearTimeout(snapFinishTimer);
      }}
      ontouchstart={() => {
        isTouching = true;
        clearTimeout(snapTimer);
        clearTimeout(snapFinishTimer);
        clearTimeout(suppressTimer);
        suppressAutoSelect = false;
        isFlyingToReticle = false;
      }}
      ontouchend={() => {
        isTouching = false;
        scheduleSnapToReticle(40);
      }}
      ontouchcancel={() => {
        isTouching = false;
        scheduleSnapToReticle(40);
      }}
      ontouchmove={() => {
        if (app.mobileListCollapsed) expandMobileList();
      }}
      onscroll={onListScroll}
      onscrollend={() => {
        if (!suppressAutoSelect && !isFlyingToReticle) scheduleSnapToReticle(20);
      }}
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
                style="height:{rowH}px"
                class:on={app.curWord?.id === w.id || app.loadingWordId === w.id}
                class:in-reticle={showReticle && reticleIdx === vStart + i}
                class:loading={app.loadingWordId === w.id}
                role="button"
                tabindex="0"
                onclick={(e) => {
                  e.preventDefault();
                  if (app.mobileListCollapsed) {
                    expandMobileList();
                    return;
                  }
                  hapticTick();
                  scrollRowIntoReticle(vStart + i, true);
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
            {#if tailPad > 0}
              <div style="height:{tailPad}px;flex-shrink:0"></div>
            {/if}
          {/if}
        {:else if app.tab === 'events'}
          {#each filteredEvents as ev, i (ev.id)}
            <div
              class="si"
              data-idx={i}
              style="height:{rowH}px"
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
    background: color-mix(in srgb, var(--green) 45%, transparent);
  }
  @media (max-width: 640px) {
    .sb-resize {
      display: none;
    }
  }

  /* ── Filter area ─────────────────────────────────────────────────────────── */
  .sb-filter {
    padding: 0.28rem var(--pad-x) 0.2rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    flex-shrink: 0;
    background: var(--sb-bg); /* always opaque — list can't show through */
    position: relative; /* stacking context above the list */
    z-index: 10;
  }

  .filter-row {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
  }
  .type-picker {
    position: relative;
    flex-shrink: 0;
    display: flex;
  }
  .type-icon-btn {
    flex-shrink: 0;
    min-width: var(--kc-w);
    height: var(--kc-h);
    padding: 0 0.35rem;
    font-family: inherit;
    font-size: var(--fs-xs);
    font-weight: 600;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    max-width: 86px;
    -webkit-tap-highlight-color: transparent;
  }
  .type-btn-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (max-width: 640px) {
    .type-icon-btn {
      padding: 0 0.45rem;
      font-size: var(--fs-sm);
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
    gap: var(--gap-sm);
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
    font-size: var(--fs-xs);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .type-arrow {
    font-size: var(--fs-label);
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
      font-size: var(--fs-base);
    }
    .type-group {
      font-size: var(--fs-xs);
    }
    .type-item {
      padding: 0.4rem 0.25rem;
    }
  }

  /* Search row: input + mode toggle */
  .search-row {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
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
    height: var(--kc-h);
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    color: var(--sb-text);
    padding: 0 1.6rem 0 0.42rem;
    border-radius: var(--r-lg);
    font-family: inherit;
    font-size: var(--fs-xs);
    outline: none;
    -webkit-appearance: none;
    appearance: none;
  }
  .sb-fi:focus {
    border-color: var(--gold-d);
  }
  .sb-fi::placeholder {
    color: var(--sb-text2);
    font-size: var(--fs-xs);
  }
  @media (max-width: 640px) {
    .sb-fi {
      font-size: var(--fs-lg);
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
    font-size: var(--fs-sm);
  }
  .fi-clr:hover {
    color: var(--text);
  }

  /* Mode toggle button — compact keycap right of input */
  .mode-btn {
    position: relative;
    flex-shrink: 0;
    width: var(--kc-w);
    height: var(--kc-h);
    font-family: inherit;
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.02em;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    -webkit-tap-highlight-color: transparent;
  }
  .mode-auto {
    position: absolute;
    top: 1px;
    right: 2px;
    font-size: var(--fs-label);
    line-height: 1;
    font-weight: 700;
    opacity: 0.85;
  }
  @media (max-width: 640px) {
    .mode-btn {
      font-size: var(--fs-md);
    }
    .mode-auto {
      font-size: var(--fs-label);
      top: 2px;
      right: 3px;
    }
  }

  /* E→L sub-filter row (FTS / Keywords) */
  .el-filters {
    gap: var(--gap-xs);
  }
  .el-filter-btn {
    flex: 1;
    height: 24px;
    font-family: inherit;
    font-size: var(--fs-label);
    font-weight: 600;
    letter-spacing: 0.02em;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    padding: 0 0.2rem;
  }
  @media (max-width: 640px) {
    .el-filter-btn {
      height: 28px;
      font-size: var(--fs-xs);
      padding: 0 0.3rem;
    }
  }

  /* Status line */
  .status-line {
    display: flex;
    align-items: center;
    gap: var(--gap-sm);
    height: 16px;
    padding: 0 0.1rem;
    flex-shrink: 0;
    /* already inside .sb-filter which is opaque */
  }
  .status-count {
    font-size: var(--fs-label);
    color: var(--sb-text2);
    letter-spacing: 0.03em;
  }
  .fts-warn {
    font-size: var(--fs-label);
    color: var(--red, var(--red));
    cursor: help;
  }
  .clr-all {
    margin-left: auto;
    font-size: var(--fs-label);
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
  .sb-list-wrap {
    position: relative;
    z-index: 1;
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .sb-list-wrap::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 18px;
    pointer-events: none;
    z-index: 2;
    background: linear-gradient(to top, var(--sb-bg), transparent);
  }
  .sb-list {
    position: relative;
    z-index: 1;
    flex: 1;
    overflow-y: auto;
    scrollbar-gutter: stable;
    display: flex;
    flex-direction: column;
    min-height: 0;
    scrollbar-width: thin;
    scrollbar-color: var(--sb-border) transparent;
    /* NO padding-right: items fill full width so highlight reaches edge */
    /* Prevent scroll on focus */
    scroll-behavior: auto;
  }
  @media (pointer: coarse) {
    .sb-list--reticle {
      scroll-snap-type: y proximity;
      scroll-padding-top: 4px;
    }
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

  /* Inner wrapper */
  .sb-list-inner {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .sb-list--reticle .sb-list-inner {
    padding-top: 4px;
  }
  .sb-reticle-bg {
    position: absolute;
    top: 4px;
    left: var(--pad-x);
    right: var(--pad-x);
    height: 28px;
    z-index: 0;
    pointer-events: none;
    border-radius: var(--r-lg);
    background: color-mix(in srgb, var(--surf2) 45%, transparent);
  }
  .sb-reticle {
    position: absolute;
    top: 4px;
    left: var(--pad-x);
    right: var(--pad-x);
    height: 28px;
    z-index: 3;
    pointer-events: none;
    border: 1px solid var(--border3);
    border-radius: var(--r-lg);
    background: transparent;
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--border3) 35%, transparent);
  }
  .sb-reticle::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    width: 0;
    height: 0;
    transform: translateY(-50%);
    border-top: 3.5px solid transparent;
    border-bottom: 3.5px solid transparent;
    border-left: 4.5px solid var(--border3);
  }

  /* ── List items ──────────────────────────────────────────────────────────── */
  .si {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    /* Match unified horizontal edge padding */
    padding: 0 var(--pad-x);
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
  .sb-list--reticle .si {
    margin: 0;
    padding: 0 var(--pad-x) 0 calc(var(--pad-x) + 12px);
    border-left: none;
    border-radius: var(--r-lg);
    scroll-snap-align: start;
    opacity: 0.72;
    transition: opacity 120ms ease;
  }
  .sb-list:not(.sb-list--scrolling):not(.sb-list--flying) .si:not(.in-reticle):hover,
  .si:not(.in-reticle):focus-visible {
    background: var(--sb-hover);
  }
  .sb-list--reticle:not(.sb-list--scrolling):not(.sb-list--flying) .si:not(.in-reticle):hover,
  .sb-list--reticle .si:focus-visible,
  .sb-list--reticle .si.in-reticle,
  .sb-list--reticle:not(.sb-list--auto-open):not(.sb-list--flying) .si.on {
    opacity: 1;
  }
  .si.on {
    background: var(--gold-g);
    border-left-color: var(--gold);
  }
  .sb-list--reticle .si.on {
    background: transparent;
  }
  .sb-list--reticle:not(.sb-list--scrolling):not(.sb-list--flying) .si.on:not(.in-reticle):hover {
    background: var(--sb-hover);
  }
  .sb-list--reticle .si.on .sn {
    color: var(--sb-text);
    font-weight: 500;
  }
  .sb-list.sb-list--auto-open:not(.sb-list--flying) .si.in-reticle .sn,
  .sb-list--reticle:not(.sb-list--auto-open):not(.sb-list--flying) .si.on .sn,
  .sb-list--reticle:not(.sb-list--flying) .si.in-reticle.on .sn {
    color: var(--gold);
    font-weight: 600;
  }
  .si.loading {
    background: var(--sb-hover);
    border-left-color: var(--gold);
    animation: si-pulse 0.9s ease-in-out infinite alternate;
    pointer-events: none;
  }
  .sb-list--reticle .si.loading {
    background: transparent;
    animation: none;
    pointer-events: auto;
  }
  /* Reticle style always takes highest precedence with instant snap-in */
  .sb-list--reticle .si.in-reticle,
  .sb-list--reticle .si.in-reticle:hover,
  .sb-list--reticle .si.in-reticle:focus-visible,
  .sb-list--reticle .si.in-reticle.on,
  .sb-list--reticle .si.in-reticle.loading {
    opacity: 1;
    background: transparent;
    transition: none;
  }
  .sb-list--reticle .si.in-reticle .sn {
    font-weight: 600;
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
    font-size: var(--fs-sm);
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
    font-size: var(--fs-label);
    color: var(--sb-text2);
    background: var(--surf2);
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
    font-size: var(--fs-label);
    color: var(--blue);
    background: var(--blue-g);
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
    .sb.mob-collapsed .sb-list-wrap::after {
      display: none;
    }
    .sb.mob-collapsed .sb-list {
      flex: 0 0 auto;
      overflow-y: auto;
      scrollbar-width: none;
      scrollbar-gutter: auto;
      max-height: var(--mob-row-h, 44px);
      padding: 0;
    }
    .sb.mob-collapsed .sb-list.sb-list--reticle {
      height: calc(var(--mob-row-h, 44px) + 8px);
      max-height: calc(var(--mob-row-h, 44px) + 8px);
      overflow-y: hidden;
    }
    .sb.mob-collapsed .sb-list--reticle .si:not(.in-reticle) {
      visibility: hidden;
    }
    .sb.mob-collapsed .sb-list::-webkit-scrollbar {
      display: none;
    }
    .si {
      height: 44px;
    }
    .sb-reticle-bg,
    .sb-reticle,
    .sb-list--reticle .si {
      border-radius: var(--r-xl);
    }
    .sb-list--reticle .si {
      padding: 0 var(--pad-x) 0 calc(var(--pad-x) + 12px);
    }
    .sn {
      font-size: var(--fs-lg);
    }
    .st {
      font-size: var(--fs-xs);
      padding: 4px 8px;
      border-radius: var(--r-md);
    }
    .sdc {
      font-size: var(--fs-xs);
      padding: 4px 8px;
      border-radius: var(--r-md);
      min-width: 20px;
    }
  }

  .empty {
    padding: 1.2rem 0.5rem;
    font-size: var(--fs-xs);
    color: var(--sb-text2);
    text-align: center;
  }
  .sb-redirect {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--fs-xs);
    color: var(--sb-text2);
    padding: 1rem;
    opacity: 0.5;
  }
</style>
