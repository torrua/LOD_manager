<script lang="ts">
  import { untrack } from 'svelte';
  import {
    app,
    applyFilter,
    selectWord,
    selectEvent,
    getActiveEvent,
    searchDefinitionsDebounced,
    searchDefinitionsNow,
    expandMobileList,
    autoCheckLoglanFallback,
  } from '../store.svelte';
  import ELResults from './ELResults.svelte';
  import Icon from './Icon.svelte';
  import { t, tUnit } from '../i18n/index.svelte';

  // ── Resize ────────────────────────────────────────────────────────────────
  let sbWidth = $state(parseInt(localStorage.getItem('sb-w') || '252'));
  let dragging = $state(false);
  $effect(() => {
    document.body.classList.toggle('sb-narrow', sbWidth < 295);
    document.body.classList.toggle('sb-no-logo', sbWidth < 252);
    document.documentElement.style.setProperty('--sb-w', `${sbWidth}px`);
    return () => {
      document.body.classList.remove('sb-narrow', 'sb-no-logo');
      document.documentElement.style.removeProperty('--sb-w');
    };
  });
  let resizeY = $state<number | null>(null);

  function updateResizeY(clientY: number, el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    const min = 32;
    const max = Math.max(min, rect.height - 32);
    resizeY = Math.max(min, Math.min(max, clientY - rect.top));
  }

  function dragStart(e: MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    updateResizeY(e.clientY, el);
    dragging = true;
    document.body.classList.add('resizing-folder');
    const sx = e.clientX,
      sw = sbWidth;
    const mm = (e2: MouseEvent) => {
      sbWidth = Math.max(232, Math.min(480, sw + e2.clientX - sx));
      updateResizeY(e2.clientY, el);
    };
    const mu = () => {
      dragging = false;
      document.body.classList.remove('resizing-folder');
      localStorage.setItem('sb-w', String(sbWidth));
      document.removeEventListener('mousemove', mm);
      document.removeEventListener('mouseup', mu);
    };
    document.addEventListener('mousemove', mm);
    document.addEventListener('mouseup', mu);
    e.preventDefault();
  }

  // ── Virtual scroll & Calendar Reticle ─────────────────────────────────────
  const rowH = 36;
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
  const tailPad = $derived(showReticle ? Math.max(0, clientH - rowH) : 0);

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

  function resetListScroll() {
    clearTimeout(snapTimer);
    clearTimeout(snapFinishTimer);
    clearTimeout(scrollSelectTimer);
    clearTimeout(suppressTimer);
    suppressAutoSelect = false;
    isFlyingToReticle = false;
    reticleIdx = 0;
    lastTickIdx = 0;
    scrollTop = 0;
    if (listEl) listEl.scrollTop = 0;
  }

  $effect(() => {
    // Keep reticle index and scroll offset in bounds when filteredWords changes
    const len = app.filteredWords?.length ?? 0;
    untrack(() => {
      if (len === 0) {
        resetListScroll();
        return;
      }
      const maxTop = Math.max(0, (len - 1) * rowH);
      const curScroll = listEl ? listEl.scrollTop : scrollTop;
      if (reticleIdx >= len || scrollTop > maxTop || curScroll > maxTop) {
        const targetIdx = reticleIdx >= len ? 0 : reticleIdx;
        const targetTop = Math.min(targetIdx * rowH, maxTop);
        clearTimeout(snapTimer);
        clearTimeout(snapFinishTimer);
        clearTimeout(scrollSelectTimer);
        clearTimeout(suppressTimer);
        suppressAutoSelect = false;
        isFlyingToReticle = false;
        reticleIdx = targetIdx;
        lastTickIdx = targetIdx;
        scrollTop = targetTop;
        if (listEl) listEl.scrollTop = targetTop;
      }
    });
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
      if (app.toolsOpen || document.querySelector('[role="dialog"]')) return;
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
        searchDefinitionsNow();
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
  const elMode = $derived(app.tab === 'words' && app.searchMode === 'el');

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

  function clearSearch() {
    expandMobileList();
    if (elMode) searchDefinitionsDebounced('');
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
  let reticleFocused = $state(false);
  let elFocused = $state(false);
  const reticleMatch = $derived.by(() => {
    const trimmed = app.searchQ.trim().toLowerCase();
    if (!trimmed || app.filteredWords.length === 0) return null;
    if (!reticleFocused) {
      const curId = app.curWord?.id;
      if (curId !== undefined) {
        const curMatch = app.filteredWords.find((w) => w.id === curId);
        if (curMatch) return curMatch;
      }
      if (reticleIdx >= 0 && reticleIdx < app.filteredWords.length) {
        return app.filteredWords[reticleIdx] ?? null;
      }
    }
    return (
      app.filteredWords.find((w) => w.name.toLowerCase() === trimmed) ??
      app.filteredWords[0] ??
      null
    );
  });
  const reticleStartsWithQuery = $derived.by(() => {
    if (!reticleMatch || !app.searchQ) return false;
    return reticleMatch.name.toLowerCase().startsWith(app.searchQ.toLowerCase());
  });
  const reticleGhostSuffix = $derived.by(() => {
    if (!reticleMatch || !app.searchQ) return '';
    if (reticleStartsWithQuery) {
      return reticleMatch.name.slice(app.searchQ.length);
    }
    return '';
  });
  const reticleGhostFirst = $derived(reticleGhostSuffix ? (reticleGhostSuffix[0] ?? '') : '');
  const reticleGhostRest = $derived(
    reticleGhostSuffix.length > 1 ? reticleGhostSuffix.slice(1) : ''
  );
  const placeholder = $derived(
    app.tab !== 'words'
      ? t('sidebar.searchEvents')
      : app.searchMode === 'el'
        ? t('sidebar.searchDefinitions')
        : t('sidebar.searchPrefix')
  );

  function handleInput(v: string) {
    expandMobileList();
    if (elMode) searchDefinitionsDebounced(v);
    else {
      app.searchQ = v;
      applyFilter();
      resetListScroll();
      autoCheckLoglanFallback(v);
      // Select exact match if present, otherwise first matching word under the filter
      const trimmed = v.trim().toLowerCase();
      if (trimmed && app.filteredWords.length > 0) {
        const target =
          app.filteredWords.find((w) => w.name.toLowerCase() === trimmed) ?? app.filteredWords[0];
        if (target && app.curWord?.id !== target.id && app.loadingWordId !== target.id) {
          selectWord(target.id);
        }
      }
    }
  }
</script>

<aside
  class={['sb', { 'mob-collapsed': app.mobileListCollapsed }]}
  style="width:{sbWidth}px;--sb-w:{sbWidth}px"
>
  <!-- Integrated inline search row only for E→L mode -->
  {#if !app.toolsOpen && app.tab === 'words' && elMode}
    <div class="sb-filter">
      <div
        class={['search-row inline-search-row', { searching: elFocused || hasQuery }]}
        style="height:{rowH}px"
      >
        <div class="reticle-input-wrap">
          {#if elFocused || hasQuery}
            <span class="reticle-ghost" aria-hidden="true">
              <span class="reticle-typed">{app.elQuery}</span>{#if elFocused}{#if !app.elQuery}<span
                    class="reticle-cursor"
                  >
                    {placeholder[0] || '\u00a0'}
                  </span><span class="reticle-ghost-tail">{placeholder.slice(1)}</span>{:else}<span
                    class="reticle-cursor"
                  >
                    &nbsp;
                  </span>{/if}{/if}
            </span>
          {/if}
          <input
            id="wsearch"
            type="text"
            class="reticle-input active el-reticle-input"
            placeholder={elFocused ? '' : placeholder}
            autocomplete="off"
            value={searchVal}
            onfocus={() => {
              elFocused = true;
              expandMobileList();
            }}
            onblur={() => {
              elFocused = false;
            }}
            onpointerdown={() => expandMobileList()}
            oninput={(e) => handleInput((e.target as HTMLInputElement).value)}
            onkeydown={(e) => {
              if (e.key === 'Escape' && hasQuery) {
                e.preventDefault();
                e.stopPropagation();
                clearSearch();
                return;
              }
              searchKeydown(e);
            }}
          />
        </div>
        {#if app.tab === 'words' && statusLine}
          {const activeEvent = $derived(getActiveEvent())}
          <span
            class="inline-count"
            title={activeEvent ? t('app.filteredTo', { name: activeEvent.name }) : statusLine}
          >
            {statusLine}
          </span>
        {/if}
        {#if hasQuery}
          <button
            type="button"
            class="fi-clr"
            onclick={clearSearch}
            title={t('sidebar.clear')}
            aria-label={t('sidebar.clear')}
          >
            <Icon name="close" size={14} />
          </button>
        {/if}
      </div>

      <!-- E→L FTS warning (mode picker moved to SearchControls) -->
      {#if app.tab === 'words' && elMode && !app.elFtsReady && app.dbOpen}
        <div class="filter-row el-filters">
          <span class="fts-warn" title={t('sidebar.ftsNotReadyTitle')}>
            {t('sidebar.likeModeWarn')}
          </span>
        </div>
      {/if}
    </div>
  {/if}

  <!-- List wrapper: hosts non-scrolling absolute reticle (doubles as native inline search input in L→E mode!) -->
  <div class="sb-list-wrap">
    {#if !app.toolsOpen && app.tab === 'words' && app.searchMode === 'le'}
      <div class="sb-reticle-bg" style="height:{rowH}px" aria-hidden="true"></div>
      <div
        class={['sb-reticle', { searching: reticleFocused || hasQuery }]}
        style="height:{rowH}px"
      >
        <div class="reticle-input-wrap">
          {#if reticleFocused || hasQuery}
            <span class="reticle-ghost" aria-hidden="true">
              {#if !reticleFocused && reticleMatch && !reticleStartsWithQuery}
                <span class="reticle-typed">{reticleMatch.name}</span>
              {:else}
                <span class="reticle-typed">
                  {app.searchQ}
                </span>{#if reticleFocused}{#if !app.searchQ}<span class="reticle-cursor">
                      {placeholder[0] || '\u00a0'}
                    </span><span class="reticle-ghost-tail">
                      {placeholder.slice(1)}
                    </span>{:else}<span class="reticle-cursor">
                      {reticleGhostFirst || '\u00a0'}
                    </span><span class="reticle-ghost-tail">
                      {reticleGhostRest}
                    </span>{/if}{:else}<span class="reticle-ghost-tail">
                    {reticleGhostSuffix}
                  </span>{/if}
              {/if}
            </span>
          {/if}
          <input
            id="wsearch"
            type="text"
            class={['reticle-input', { active: reticleFocused || hasQuery }]}
            placeholder={!reticleFocused && !showReticle ? placeholder : ''}
            aria-label={t('sidebar.searchPrefix')}
            autocomplete="off"
            spellcheck="false"
            value={app.searchQ}
            onfocus={() => {
              reticleFocused = true;
              expandMobileList();
            }}
            onblur={() => {
              reticleFocused = false;
            }}
            onpointerdown={() => expandMobileList()}
            oninput={(e) => handleInput((e.target as HTMLInputElement).value)}
            onkeydown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (app.searchQ) clearSearch();
                (e.currentTarget as HTMLInputElement).blur();
                return;
              }
              if (e.key === 'Enter') {
                const cur = reticleMatch;
                if (cur && app.searchQ.trim()) {
                  selectWord(cur.id);
                }
                (e.currentTarget as HTMLInputElement).blur();
                return;
              }
              searchKeydown(e);
            }}
          />
        </div>
        {#if hasQuery && reticleMatch}
          {#if app.prefs.showTypeTag && reticleMatch.type_name}
            <span class="st reticle-badge">{reticleMatch.type_name}</span>
          {/if}
          {#if app.prefs.showDefCount}
            <span class="sdc reticle-badge">{reticleMatch.def_count}</span>
          {/if}
        {/if}
        {#if hasQuery}
          <span class="reticle-count">{app.filteredWords.length}</span>
          <button
            type="button"
            class="reticle-clr"
            onclick={() => {
              clearSearch();
              document.getElementById('wsearch')?.focus();
            }}
            title={t('sidebar.clear')}
            aria-label={t('sidebar.clear')}
          >
            <Icon name="close" size={14} />
          </button>
        {/if}
      </div>
    {/if}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class={[
        'sb-list',
        {
          'sb-list--reticle': showReticle,
          'sb-list--auto-open': app.prefs.autoOpenOnScroll,
          'sb-list--flying': isFlyingToReticle,
          'sb-list--scrolling': isScrolling,
        },
      ]}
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
        {#if app.toolsOpen}
          <div class="sb-redirect">
            <Icon name="settings" size={20} />
            <span>{t('nav.toolsSettings')}</span>
          </div>
        {:else if app.tab === 'words'}
          {#if app.searchMode === 'el'}
            <ELResults />
          {:else if !app.filteredWords || app.filteredWords.length === 0}
            <div class="empty">{t('sidebar.noWords')}</div>
          {:else}
            <div style="height:{topPad}px;flex-shrink:0"></div>
            {#each app.filteredWords.slice(vStart, vEnd) as w, i (w.id)}
              <div
                class={[
                  'si',
                  {
                    on: app.curWord?.id === w.id || app.loadingWordId === w.id,
                    'in-reticle': showReticle && reticleIdx === vStart + i,
                    loading: app.loadingWordId === w.id,
                  },
                ]}
                data-idx={vStart + i}
                style="height:{rowH}px"
                role="button"
                tabindex="0"
                onclick={(e) => {
                  e.preventDefault();
                  if (app.mobileListCollapsed) {
                    expandMobileList();
                    return;
                  }
                  hapticTick();
                  if (app.searchQ) {
                    app.searchQ = '';
                    applyFilter();
                    const fullIdx = app.filteredWords.findIndex((x) => x.id === w.id);
                    if (fullIdx >= 0) scrollRowIntoReticle(fullIdx, false);
                  } else {
                    scrollRowIntoReticle(vStart + i, true);
                  }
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
          {const selectedEventIdx = $derived(
            filteredEvents.findIndex((e) => e.id === app.curEvent?.id)
          )}
          {#if selectedEventIdx >= 0}
            <div
              class="ev-reticle-bg"
              style="height:{rowH}px;transform:translateY({selectedEventIdx * rowH}px)"
              aria-hidden="true"
            ></div>
            <div
              class="ev-reticle"
              style="height:{rowH}px;transform:translateY({selectedEventIdx * rowH}px)"
              aria-hidden="true"
            ></div>
          {/if}
          {#each filteredEvents as ev, i (ev.id)}
            <div
              class={['si ev-item', { on: app.curEvent?.id === ev.id }]}
              data-idx={i}
              style="height:{rowH}px"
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
    class={['sb-resize', { drag: dragging }]}
    style:--resize-y={resizeY !== null ? `${resizeY}px` : '50%'}
    onmousemove={(e) => updateResizeY(e.clientY, e.currentTarget)}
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
    border-right: none;
    display: flex;
    flex-direction: column;
    position: relative;
    flex-shrink: 0;
    min-width: 232px;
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

  /* Resize handle — aligned directly in the gap between scrollbar and folder */
  .sb-resize {
    position: absolute;
    top: 12px;
    right: -11.5px;
    bottom: 12px;
    width: 10px;
    cursor: col-resize;
    z-index: var(--z-drawer);
  }
  .sb-resize::after {
    content: '';
    position: absolute;
    left: 50%;
    top: var(--resize-y, 50%);
    width: 4px;
    height: 64px;
    border-radius: 999px;
    transform: translate(-50%, -50%);
    background: transparent;
    transition:
      background 160ms ease,
      height 160ms ease;
  }
  .sb-resize:hover::after {
    background: var(--gold-d);
  }
  .sb-resize.drag::after {
    background: var(--gold);
    height: 84px;
  }
  @media (max-width: 640px) {
    .sb-resize {
      display: none;
    }
  }

  /* ── Integrated inline search (first row of the list) ── */
  .sb-filter {
    padding: 4px var(--pad-x) 0;
    display: flex;
    flex-direction: column;
    gap: var(--gap-xs);
    flex-shrink: 0;
    background: var(--sb-bg);
    position: relative;
    z-index: var(--z-sticky);
  }
  .inline-search-row {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 36px;
    padding: 0 5px 0 12px;
    border: 1px solid var(--border3);
    border-radius: calc(var(--r-md) + 4px);
    background: color-mix(in srgb, var(--surf2) 45%, transparent);
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--border3) 35%, transparent);
    transition:
      border-color var(--tr-fast),
      background var(--tr-fast);
  }
  .inline-search-row:focus-within,
  .inline-search-row.searching {
    border-color: var(--gold-d);
    background: var(--surf2);
  }
  .el-reticle-input {
    font-size: var(--fs-lg);
  }
  .inline-count {
    font-size: var(--fs-label);
    color: var(--sb-text2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .filter-row {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
  }
  /* Search row */
  .search-row {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
  }
  @media (max-width: 640px) {
    .inline-search-row {
      height: 36px;
    }
  }
  .fi-clr {
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    color: var(--sb-text2);
    cursor: pointer;
    padding: 0;
    flex-shrink: 0;
    transition: color var(--tr-fast);
  }
  .fi-clr:hover {
    color: var(--text);
  }

  /* E→L sub-filter warning row */
  .el-filters {
    gap: var(--gap-xs);
  }

  .fts-warn {
    font-size: var(--fs-label);
    color: var(--red);
    cursor: help;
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
  .sb-list {
    position: relative;
    z-index: 1;
    flex: 1;
    margin-top: 4px;
    overflow-y: auto;
    scrollbar-gutter: stable;
    display: flex;
    flex-direction: column;
    min-height: 0;
    /* NO padding-right: items fill full width so highlight reaches edge */
    /* Prevent scroll on focus */
    scroll-behavior: auto;
  }
  .sb-list::-webkit-scrollbar {
    width: 4px;
  }
  .sb-list::-webkit-scrollbar-track {
    background: transparent;
    margin: 6px 0;
  }
  .sb-list::-webkit-scrollbar-thumb {
    background: var(--border2);
    border-radius: 999px;
  }
  .sb-list::-webkit-scrollbar-thumb:hover {
    background: var(--border3);
  }

  /* Inner wrapper */
  .sb-list-inner {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .sb-list-inner .empty {
    padding-top: calc(var(--kc-h) + 1.75rem);
  }
  .sb-reticle-bg {
    position: absolute;
    top: 4px;
    left: var(--pad-x);
    right: var(--pad-x);
    height: 36px;
    z-index: 0;
    pointer-events: none;
    border-radius: calc(var(--r-md) + 4px);
    background: color-mix(in srgb, var(--surf2) 45%, transparent);
  }
  .sb-reticle {
    position: absolute;
    top: 4px;
    left: var(--pad-x);
    right: var(--pad-x);
    height: 36px;
    z-index: calc(var(--z-base) + 3);
    pointer-events: none;
    display: flex;
    align-items: center;
    padding: 0 5px 0 12px;
    gap: 4px;
    border: 1px solid var(--border3);
    border-radius: calc(var(--r-md) + 4px);
    background: transparent;
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--border3) 35%, transparent);
    transition:
      border-color var(--tr-fast),
      background var(--tr-fast);
  }
  .sb-reticle.searching {
    border-color: var(--gold-d);
    background: var(--surf2);
  }
  .reticle-input-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
  }
  .reticle-ghost {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    font-family: inherit;
    font-size: var(--fs-lg);
    font-weight: 600;
    line-height: 1;
    letter-spacing: normal;
    pointer-events: none;
    white-space: pre;
    overflow: hidden;
  }
  .reticle-typed {
    color: var(--gold);
    line-height: 1;
  }
  .reticle-cursor {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1ch;
    padding: 0;
    line-height: 1;
    height: 1.25em;
    border-radius: 1px;
    animation: termInverseBlink 1.1s steps(1, end) infinite;
  }
  @keyframes termInverseBlink {
    0%,
    49% {
      background: var(--gold);
      color: var(--bg);
    }
    50%,
    100% {
      background: transparent;
      color: var(--text3);
    }
  }
  .reticle-ghost-tail {
    color: var(--text3);
    line-height: 1;
  }
  .reticle-input {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    line-height: 1;
    letter-spacing: normal;
    margin: 0;
    background: transparent;
    border: none;
    outline: none;
    padding: 0;
    font-family: inherit;
    font-size: var(--fs-lg);
    font-weight: 600;
    color: transparent;
    caret-color: transparent;
    pointer-events: auto;
    cursor: text;
    opacity: 0;
    transition: opacity var(--tr-fast);
  }
  .reticle-badge {
    pointer-events: none;
    flex-shrink: 0;
  }
  @media (max-width: 640px) {
    .reticle-input,
    .reticle-ghost {
      font-size: var(--fs-lg);
    }
  }
  .reticle-input.active {
    opacity: 1;
  }
  .reticle-input::placeholder {
    color: var(--text3);
    font-family: inherit;
    font-size: inherit;
    font-weight: inherit;
    opacity: 0.55;
  }
  .reticle-count {
    font-size: var(--fs-label);
    color: var(--text2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    flex-shrink: 0;
    pointer-events: none;
  }
  .reticle-clr {
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    color: var(--text2);
    cursor: pointer;
    padding: 0;
    flex-shrink: 0;
    pointer-events: auto;
    transition: color var(--tr-fast);
  }
  .reticle-clr:hover {
    color: var(--text);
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
  .ev-reticle-bg,
  .ev-reticle {
    position: absolute;
    top: 0;
    left: var(--pad-x);
    right: var(--pad-x);
    pointer-events: none;
    border-radius: calc(var(--r-md) + 4px);
    transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
  }
  .ev-reticle-bg {
    z-index: 0;
    background: color-mix(in srgb, var(--surf2) 45%, transparent);
  }
  .ev-reticle {
    z-index: calc(var(--z-base) + 3);
    border: 1px solid var(--border3);
    background: transparent;
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--border3) 35%, transparent);
  }
  .ev-reticle::before {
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
  .ev-item {
    position: relative;
    z-index: 1;
    margin: 0 calc(var(--pad-x) - 4px) 0 var(--pad-x);
    padding: 0 6px 0 12px;
    border-left: none;
    border-radius: calc(var(--r-md) + 4px);
    background: transparent;
    opacity: 0.72;
    transition:
      background var(--tr-fast),
      opacity 120ms ease;
  }
  .ev-item:hover,
  .ev-item:focus-visible,
  .ev-item.on {
    opacity: 1;
  }
  .ev-item:hover {
    background: var(--sb-hover);
  }
  .si.ev-item.on {
    background: transparent !important;
    border-left-color: transparent !important;
  }
  .ev-item.on .sn {
    color: var(--gold);
    font-weight: 600;
  }
  .sb-list--reticle .si {
    margin: 0 calc(var(--pad-x) - 4px) 0 var(--pad-x);
    padding: 0 5px 0 12px;
    gap: 4px;
    border-left: none;
    border-radius: calc(var(--r-md) + 4px);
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
    font-size: var(--fs-lg);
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
    font-size: var(--fs-xs);
    color: var(--sb-text2);
    background: var(--surf2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 26px;
    padding: 0 8px;
    border-radius: var(--r-md);
    flex-shrink: 0;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: center;
  }
  .sdc {
    font-size: var(--fs-xs);
    color: var(--blue);
    background: var(--blue-g);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 26px;
    padding: 0 8px;
    border-radius: var(--r-md);
    flex-shrink: 0;
    min-width: 20px;
    text-align: center;
  }
  @media (max-width: 640px) {
    .sb-list {
      scrollbar-gutter: auto;
      scrollbar-width: none;
    }
    .sb-list::-webkit-scrollbar {
      display: none;
    }
    .sb-list--reticle .si,
    .ev-item {
      margin: 0 var(--pad-x);
    }
    .sb.mob-collapsed {
      height: auto;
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
      height: calc(var(--mob-row-h, 44px) + 4px);
      max-height: calc(var(--mob-row-h, 44px) + 4px);
      overflow-y: hidden;
    }
    .sb.mob-collapsed .sb-list--reticle .si:not(.in-reticle) {
      visibility: hidden;
    }
    .sb.mob-collapsed .sb-list::-webkit-scrollbar {
      display: none;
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
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    text-align: center;
    font-size: var(--fs-xs);
    color: var(--sb-text2);
    padding: 1rem;
    opacity: 0.5;
  }
</style>
