<script lang="ts">
  import { onMount } from 'svelte';
  import { openFilePicker, saveFileDialog } from './lib/tauriBridge';
  import { isTauri, isTelegram } from './lib/api';
  import { i18n, LOCALES, setLocale, t } from './lib/i18n/index.svelte';
  import type { TranslationKey } from './lib/i18n/index.svelte';
  import {
    app,
    applyThemeToDocument,
    resolveTheme,
    toggleTheme,
    toggleReadonly,
    toast,
    goBack,
    goForward,
    canGoBack,
    canGoForward,
    getLastDbPath,
    getDefaultDbPath,
    openDb,
    createDb,
    initWebMode,
    selectWord,
    selectWordByName,
    applyFilter,
    initPlatform,
    pushHistory,
    expandMobileList,
  } from './lib/store.svelte';
  import Icon from './lib/components/Icon.svelte';
  import type { Tab } from './types';
  import Sidebar from './lib/components/Sidebar.svelte';
  import SearchControls from './lib/components/SearchControls.svelte';
  import WordDetail from './lib/components/WordDetail.svelte';
  import WordForm from './lib/components/WordForm.svelte';
  import EventDetail from './lib/components/EventDetail.svelte';
  import EventForm from './lib/components/EventForm.svelte';
  import TypesPanel from './lib/components/TypesPanel.svelte';
  import AuthorsPanel from './lib/components/AuthorsPanel.svelte';
  import HelpPanel from './lib/components/HelpPanel.svelte';
  import ToolsDrawer from './lib/components/ToolsDrawer.svelte';
  import Toast from './lib/components/Toast.svelte';
  import ConfirmDeleteModal from './lib/components/ConfirmDeleteModal.svelte';
  import SyncConflictModal from './lib/components/SyncConflictModal.svelte';

  function handleStartParam(param: string) {
    if (!param) return;
    const cleanParam = param.trim();
    if (cleanParam.startsWith('w_')) {
      const val = cleanParam.slice(2);
      if (/^\d+$/.test(val)) {
        selectWord(parseInt(val, 10));
      } else {
        selectWordByName(val);
      }
    } else if (/^\d+$/.test(cleanParam)) {
      selectWord(parseInt(cleanParam, 10));
    } else {
      selectWordByName(cleanParam);
    }
  }

  function handleTgBack() {
    if (app.toolsOpen) {
      app.toolsOpen = false;
      return;
    }
    if (app.editing) {
      app.editing = false;
      app.panel = app.curWord ? 'word' : app.curEvent ? 'event' : 'welcome';
      return;
    }
    if (app.panel === 'help') {
      closeHelp();
      return;
    }
    if (app.tab !== 'words') {
      app.tab = 'words';
      app.panel = 'welcome';
      app.mobileShowList = true;
      return;
    }
    if (app.curWord !== null || app.panel !== 'welcome') {
      app.curWord = null;
      app.panel = 'welcome';
      app.mobileShowList = true;
      return;
    }
    if (canGoBack()) {
      goBack();
    }
  }

  let topBarEl = $state<HTMLElement | undefined>(undefined);
  let tblEl = $state<HTMLElement | undefined>(undefined);
  let tbrEl = $state<HTMLElement | undefined>(undefined);
  let tabsEl = $state<HTMLElement | undefined>(undefined);
  let tabsCompact = $state(false);
  let fullTabsThreshold = 0;

  $effect(() => {
    void i18n.locale;
    fullTabsThreshold = 0;
    tabsCompact = false;
  });

  $effect(() => {
    void i18n.locale;
    void app.dbOpen;
    void app.tab;
    void app.readonly;
    if (!topBarEl || !tblEl || !tbrEl || !tabsEl) return;

    const update = () => {
      if (!topBarEl || !tblEl || !tbrEl || !tabsEl) return;
      const barW = topBarEl.clientWidth;
      if (!tabsCompact) {
        let tblContentW = 0;
        const children = Array.from(tblEl.children) as HTMLElement[];
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (child) tblContentW += child.offsetWidth;
          if (i > 0) tblContentW += 6;
        }
        const needed = tblContentW + tbrEl.offsetWidth + 24;
        fullTabsThreshold = needed;
        if (barW < needed) {
          tabsCompact = true;
        }
      } else if (fullTabsThreshold > 0 && barW >= fullTabsThreshold + 12) {
        tabsCompact = false;
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(topBarEl);
    ro.observe(tbrEl);
    return () => ro.disconnect();
  });

  let deskTopEl = $state<HTMLElement | undefined>(undefined);
  let deskActionsEl = $state<HTMLElement | undefined>(undefined);
  let mainTabsEl = $state<HTMLElement | undefined>(undefined);
  let deskTabsCompact = $state(false);
  let deskFullTabsW = 0;

  $effect(() => {
    void i18n.locale;
    void app.toolsOpen;
    const isHelp = app.panel === 'help';
    void isHelp;
    void isMobile;
    deskFullTabsW = 0;
    deskTabsCompact = false;
  });

  $effect(() => {
    void i18n.locale;
    void app.toolsOpen;
    const isHelp = app.panel === 'help';
    void isHelp;
    void app.tab;
    void isMobile;
    if (!deskTopEl || !deskActionsEl || !mainTabsEl) return;

    const update = () => {
      if (!deskTopEl || !deskActionsEl || !mainTabsEl) return;
      const cs = getComputedStyle(deskTopEl);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const gap = parseFloat(cs.columnGap) || 0;
      const available = deskTopEl.clientWidth - padL - padR - deskActionsEl.offsetWidth - gap;
      if (!deskTabsCompact) {
        deskFullTabsW = mainTabsEl.offsetWidth;
        if (available < deskFullTabsW + 8) {
          deskTabsCompact = true;
        }
      } else if (deskFullTabsW > 0 && available >= deskFullTabsW + 20) {
        deskTabsCompact = false;
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(deskTopEl);
    ro.observe(deskActionsEl);
    return () => ro.disconnect();
  });

  onMount(() => {
    // Initialize mobile detection
    const checkMobile = () => {
      isMobile = window.innerWidth <= 640;
      if (!isMobile) expandMobileList();
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);

    // Follow OS theme changes live when themeMode === 'system'
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => {
      if (app.themeMode === 'system') {
        app.theme = resolveTheme('system');
        applyThemeToDocument(app.theme, 'system');
      }
    };
    darkMq.addEventListener('change', onSchemeChange);

    (async () => {
      applyThemeToDocument(app.theme, app.themeMode);

      // Initialize platform detection
      await initPlatform();

      // Hook into Telegram WebApp lifecycle
      if (isTelegram && typeof window !== 'undefined' && window.Telegram?.WebApp) {
        const tg = window.Telegram.WebApp;
        tg.ready();
        tg.expand();
        if (typeof tg.disableVerticalSwipes === 'function') {
          tg.disableVerticalSwipes();
        }

        // Sync theme with Telegram
        const syncTgTheme = () => {
          if (tg.colorScheme) {
            app.theme = tg.colorScheme === 'light' ? 'light' : 'dark';
            localStorage.setItem('lod-theme', app.theme);
            applyThemeToDocument(app.theme);
          }
        };
        syncTgTheme();
        tg.onEvent('themeChanged', syncTgTheme);

        // Native back button handler
        tg.BackButton.onClick(handleTgBack);
      }

      // ── DB auto-open / Web mode auto-connect ────────────────────────────────
      if (!isTauri) {
        await initWebMode();
      } else if (app.currentPlatform === 'android') {
        // On Android always open the canonical path inside app_data_dir.
        // This directory survives app updates and is not affected by
        // Scoped Storage restrictions (Android 10+).
        // SQLite's Connection::open() creates the file if it doesn't exist.
        try {
          const dbPath = await getDefaultDbPath();
          await openDb(dbPath);
        } catch (e) {
          toast(t('toast.dbError', { err: String(e) }), 'err');
        }
      } else {
        const last = getLastDbPath();
        if (last) {
          await openDb(last).catch(() => {
            // Path is stale (file moved/deleted) — clear it so next launch is clean
            localStorage.removeItem('lod-last-db');
          });
        }
      }

      // ── Deep linking via start_param or query params ────────────────────────
      const startParam =
        (typeof window !== 'undefined' && window.Telegram?.WebApp?.initDataUnsafe?.start_param) ||
        (typeof window !== 'undefined' &&
          (new URLSearchParams(window.location.search).get('tgWebAppStartParam') ||
            new URLSearchParams(window.location.search).get('startapp') ||
            new URLSearchParams(window.location.search).get('w')));
      if (startParam) {
        handleStartParam(startParam);
      }
    })();

    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        document.getElementById('wsearch')?.focus();
      }
      if (e.ctrlKey && e.key === 'n' && app.dbOpen && !app.readonly) {
        e.preventDefault();
        handleNew();
      }
      if (e.key === 'Escape') {
        if (app.toolsOpen) {
          app.toolsOpen = false;
          return;
        }
        if (app.editing) {
          app.editing = false;
          app.panel = app.curWord ? 'word' : app.curEvent ? 'event' : 'welcome';
        } else if (app.panel === 'help') {
          closeHelp();
        }
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
      // Desktop type-to-search: route printable chars into #wsearch when outside editable controls
      if (
        app.tab === 'words' &&
        app.dbOpen &&
        !app.toolsOpen &&
        !app.editing &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        e.key.length === 1 &&
        e.key !== ' '
      ) {
        const tgt = e.target as HTMLElement | null;
        const isEditable =
          tgt &&
          (tgt.tagName === 'INPUT' ||
            tgt.tagName === 'TEXTAREA' ||
            tgt.tagName === 'SELECT' ||
            tgt.isContentEditable);
        if (!isEditable) {
          const inp = document.getElementById('wsearch') as HTMLInputElement | null;
          inp?.focus();
        }
      }
    };
    // Mouse back (button 3) / forward (button 4) — extra side buttons on desktop mice
    const mouseHandler = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        goBack();
      }
      if (e.button === 4) {
        e.preventDefault();
        goForward();
      }
    };
    document.addEventListener('keydown', handler);
    document.addEventListener('mouseup', mouseHandler);
    return () => {
      document.removeEventListener('keydown', handler);
      document.removeEventListener('mouseup', mouseHandler);
      window.removeEventListener('resize', checkMobile);
      darkMq.removeEventListener('change', onSchemeChange);
      if (isTelegram && typeof window !== 'undefined' && window.Telegram?.WebApp) {
        window.Telegram.WebApp.BackButton.offClick(handleTgBack);
      }
    };
  });

  $effect(() => {
    if (!isTelegram || typeof window === 'undefined' || !window.Telegram?.WebApp) return;
    const tg = window.Telegram.WebApp;
    const shouldShow =
      app.toolsOpen ||
      app.editing ||
      app.tab !== 'words' ||
      app.curWord !== null ||
      app.panel !== 'welcome' ||
      canGoBack();

    if (shouldShow) {
      tg.BackButton.show();
    } else {
      tg.BackButton.hide();
    }
  });

  $effect(() => {
    if (app.readonly) document.documentElement.setAttribute('data-ro', '1');
    else document.documentElement.removeAttribute('data-ro');
  });

  // ── Smart bars: DISABLED ────────
  const barsHidden = $state(false);

  // Smart bars functionality removed

  // Smart bars functionality removed

  // ── compact bottom-bar new-item sheet ─────────────────────────────
  let newSheetOpen = $state(false);

  // ── Mobile split-pane resize ───────────────────────────────────────
  let mobileSplitHeight = $state(44); // percentage for sidebar height
  let draggingSplit = $state(false);
  let isMobile = $state(false);

  function mobileSplitStart(e: TouchEvent | MouseEvent) {
    expandMobileList();
    draggingSplit = true;
    const startY = 'touches' in e ? e.touches[0]?.clientY || 0 : e.clientY;
    const startHeight = mobileSplitHeight;

    const move = (e2: TouchEvent | MouseEvent) => {
      if (!draggingSplit) return;
      const currentY = 'touches' in e2 ? e2.touches[0]?.clientY || 0 : e2.clientY;
      const deltaY = currentY - startY;
      const workspaceHeight = document.querySelector('.workspace')?.clientHeight || 400;
      const sbFilterH =
        document.querySelector<HTMLElement>('.sb-wrap .sb-filter')?.offsetHeight ?? 0;
      const minPx = sbFilterH > 0 ? sbFilterH + 44 : 44;
      const minHeightPct = (minPx / workspaceHeight) * 100;
      const newHeight = startHeight + (deltaY / workspaceHeight) * 100;
      mobileSplitHeight = Math.max(minHeightPct, Math.min(70, newHeight));
    };

    const end = () => {
      draggingSplit = false;
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', end);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
    };

    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', end);
    document.addEventListener('touchmove', move);
    document.addEventListener('touchend', end);

    e.preventDefault();
  }

  const ALL_ITEMS: Array<{
    tab: Tab;
    icon: string;
    labelKey: TranslationKey;
    action: () => void;
  }> = [
    {
      tab: 'words' as const,
      icon: 'book-open',
      labelKey: 'nav.newWordLabel',
      action: () => {
        app.tab = 'words';
        app.panel = 'word-form';
        app.curWord = null;
        app.editing = true;
        app.mobileShowList = false;
      },
    },
    {
      tab: 'events' as const,
      icon: 'events',
      labelKey: 'nav.newEventLabel',
      action: () => {
        app.tab = 'events';
        app.panel = 'event-form';
        app.curEvent = null;
        app.editing = true;
        app.mobileShowList = false;
      },
    },
    {
      tab: 'types' as const,
      icon: 'types',
      labelKey: 'nav.newTypeLabel',
      action: () => {
        app.tab = 'types';
        app.panel = 'types';
        app.mobileShowList = false;
        app.newSignal++;
      },
    },
    {
      tab: 'authors' as const,
      icon: 'authors',
      labelKey: 'nav.newAuthorLabel',
      action: () => {
        app.tab = 'authors';
        app.panel = 'authors';
        app.mobileShowList = false;
        app.newSignal++;
      },
    },
  ];
  // ── Tab definitions (used in header and mobile bar)
  const TABS: Array<[Tab, string, TranslationKey]> = [
    ['words', 'book-open', 'tab.words'],
    ['events', 'events', 'tab.events'],
    ['types', 'types', 'tab.types'],
    ['authors', 'authors', 'tab.authors'],
  ];

  const TOOLS_TABS: Array<[typeof app.toolsTab, string, TranslationKey]> = isTauri
    ? [
        ['settings', 'settings', 'tools.tab.settings'],
        ['database', 'database', 'tools.tab.database'],
        ['history', 'history', 'tools.tab.history'],
        ['import', 'import', 'tools.tab.import'],
        ['export', 'export', 'tools.tab.export'],
      ]
    : [
        ['settings', 'settings', 'tools.tab.settings'],
        ['database', 'database', 'tools.tab.database'],
        ['history', 'history', 'tools.tab.history'],
        ['export', 'export', 'tools.tab.export'],
      ];

  // ── Tab switching (from header on desktop) ────────────────────────────────
  function setTab(t: Tab) {
    expandMobileList();
    app.tab = t;
    app.editing = false;
    app.searchQ = '';
    app.typeFilter = '';
    applyFilter();
    if (t === 'types') {
      app.panel = 'types';
      app.mobileShowList = true;
    } else if (t === 'authors') {
      app.panel = 'authors';
      app.mobileShowList = true;
    } else if (t === 'words') {
      app.panel = app.curWord ? 'word' : 'welcome';
      app.mobileShowList = true;
      if (app.curWord) pushHistory({ tab: 'words', id: app.curWord.id });
    } else if (t === 'events') {
      if (!app.curEvent && app.events.length > 0) {
        app.curEvent =
          [...app.events].sort(
            (a, b) => (b.date || '').localeCompare(a.date || '') || b.event_id - a.event_id
          )[0] ?? null;
      }
      app.panel = app.curEvent ? 'event' : 'welcome';
      app.mobileShowList = true;
      if (app.curEvent) pushHistory({ tab: 'events', id: app.curEvent.id });
    }
  }

  // ── Swipe gesture (mobile) ────────────────────────────────────────────────
  // Swipe right → back to word list (or browser back if nothing to show)
  let _swipeX = 0,
    _swipeT = 0;
  function onTouchStart(e: TouchEvent) {
    _swipeX = e.touches[0]?.clientX || 0;
    _swipeT = Date.now();
    // Restore bars only on edge-swipe intent, not on every tap
  }
  function onTouchEnd(e: TouchEvent) {
    const dx = (e.changedTouches[0]?.clientX || 0) - _swipeX;
    const dt = Date.now() - _swipeT;
    const fast = dt < 400;
    const bigEnough = dx > 72;
    const fromEdge = _swipeX < 30;
    if (fast && bigEnough) {
      if (fromEdge) {
        if (canGoBack()) {
          goBack();
        } else if (!app.mobileShowList) {
          app.mobileShowList = true;
        }
      } else if (!app.mobileShowList) {
        if (app.tab === 'types' || app.tab === 'authors') {
          goBack();
        } else {
          app.mobileShowList = true;
        }
      }
      // Swipe navigation = user is reorienting
    }
  }

  const sheetItems = $derived(app.readonly ? [] : ALL_ITEMS);

  function handleNew() {
    if (app.tab === 'words') {
      app.panel = 'word-form';
      app.curWord = null;
      app.editing = true;
      app.mobileShowList = false;
    }
    if (app.tab === 'events') {
      app.panel = 'event-form';
      app.curEvent = null;
      app.editing = true;
      app.mobileShowList = false;
    }
    if (app.tab === 'types') {
      app.newSignal++;
      app.mobileShowList = false;
      app.editing = true;
    }
    if (app.tab === 'authors') {
      app.newSignal++;
      app.mobileShowList = false;
      app.editing = true;
    }
  }
  function newLabel() {
    if (app.tab === 'words') return t('nav.newWord');
    if (app.tab === 'events') return t('nav.newEvent');
    if (app.tab === 'types') return t('nav.newType');
    if (app.tab === 'authors') return t('nav.newAuthor');
    return '';
  }
  function closeHelp() {
    if (app.tab === 'types') {
      app.panel = 'types';
    } else if (app.tab === 'authors') {
      app.panel = 'authors';
    } else if (app.tab === 'events') {
      app.panel = app.curEvent ? 'event' : 'welcome';
    } else {
      app.panel = app.curWord ? 'word' : 'welcome';
    }
    if (isMobile && app.panel === 'welcome') {
      app.mobileShowList = true;
    }
  }
  function handleLogoClick() {
    app.toolsOpen = false;
    app.editing = false;
    app.mobileShowList = true;
    app.tab = 'words';
    app.panel = app.curWord ? 'word' : 'welcome';
    newSheetOpen = false;
  }
  const canNew = $derived(
    app.dbOpen &&
      !app.readonly &&
      (app.tab === 'words' || app.tab === 'events' || app.tab === 'types' || app.tab === 'authors')
  );

  // Close sheet on Escape
  $effect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && newSheetOpen) {
        newSheetOpen = false;
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', close, true);
    return () => document.removeEventListener('keydown', close, true);
  });

  // When DB opened/created empty, nudge user to import
  $effect(() => {
    if (app.suggestImport) {
      app.suggestImport = false;
      app.toolsOpen = true;
      app.toolsTab = 'import';
    }
  });
</script>

<div
  class={['app', { 'bars-hidden': barsHidden }]}
  data-theme={app.theme}
  ontouchstart={onTouchStart}
  ontouchend={onTouchEnd}
  role="application"
>
  <header class="top-bar" bind:this={topBarEl}>
    <!-- Left: logo + back (mobile) -->
    <div class="tbl" bind:this={tblEl}>
      <button class="logo" onclick={handleLogoClick} aria-label={t('app.homeAria')}>
        <Icon name="logo" size={20} />
        <span class="logo-text">LOD</span>
      </button>
      <!-- Mobile keeps header tabs; desktop moves section tabs onto the main paper sheet -->
      {#if app.dbOpen}
        <div class="hdr-sep show-compact"></div>
        <nav class={['header-tabs show-compact', { compact: tabsCompact }]} bind:this={tabsEl}>
          {#each TABS as [tabKey, icon, labelKey]}
            <button
              class={[
                'htab btn-keycap',
                { on: app.tab === tabKey, 'btn-active': app.tab === tabKey },
              ]}
              onclick={() => setTab(tabKey)}
              title={t(labelKey)}
            >
              <Icon name={icon} size={15} />
              <span>{t(labelKey)}</span>
            </button>
          {/each}
        </nav>
        {#if app.tab === 'words'}
          <div class="hdr-sep hide-compact"></div>
          <SearchControls />
        {/if}
        <div class="hdr-sep hide-compact"></div>
        <button
          class="btn btn-ic btn-keycap hide-compact"
          onclick={goBack}
          disabled={!canGoBack()}
          title={t('nav.back')}
        >
          <Icon name="arrow-left" size={18} />
        </button>
        <button
          class="btn btn-ic btn-keycap hide-compact"
          onclick={goForward}
          disabled={!canGoForward()}
          title={t('nav.forward')}
        >
          <Icon name="arrow-right" size={18} />
        </button>
      {/if}
    </div>

    <!-- Right: actions -->
    <div class="tbr" bind:this={tbrEl}>
      {#if app.dbOpen && canNew}
        <button
          class="btn btn-ic btn-keycap btn-g hide-compact"
          onclick={handleNew}
          title={newLabel()}
        >
          <Icon name="plus" size={18} />
        </button>
      {/if}
    </div>
  </header>

  {#if !app.dbOpen}
    <div class="no-db">
      <div class="no-db-inner">
        <div class="no-db-icon"><Icon name="words" size={64} /></div>
        <h1>{t('app.title')}</h1>
        {#if !isTauri}
          <p>{t('app.connecting')}</p>
          <div class="no-db-btns">
            <button class="btn btn-au btn-lg btn-keycap" onclick={initWebMode}>
              {t('app.reconnect')}
            </button>
          </div>
        {:else if app.currentPlatform === 'android'}
          <p>{t('app.dbLoading')}</p>
          <p style="font-size: var(--fs-sm);color:var(--text2);margin-top:0.5rem">
            {t('app.dbLoadingHint')}
          </p>
          <div class="no-db-btns">
            <button
              class="btn btn-au btn-lg btn-keycap"
              onclick={() => {
                // Force-open the canonical lod.db (creates if missing) then show import
                (async () => {
                  try {
                    const dbPath = await getDefaultDbPath();
                    await openDb(dbPath);
                  } catch (e) {
                    toast(String(e), 'err');
                  }
                })();
              }}
            >
              {t('app.retryImport')}
            </button>
          </div>
        {:else}
          <p>{t('app.noDbPrompt')}</p>
          <div class="no-db-btns">
            <button
              class="btn btn-au btn-lg btn-keycap"
              onclick={async () => {
                const p = await openFilePicker({
                  title: t('app.openDbTitle'),
                  filters: [{ name: 'SQLite', extensions: ['db', 'sqlite', 'sqlite3'] }],
                });
                if (p) await openDb(p as string).catch((e) => toast(String(e), 'err'));
              }}
            >
              {t('app.openDb')}
            </button>
            <button
              class="btn btn-g btn-lg btn-keycap"
              onclick={async () => {
                const p = await saveFileDialog({
                  title: t('app.createDbTitle'),
                  defaultPath: 'loglan.db',
                  filters: [{ name: 'SQLite', extensions: ['db'] }],
                });
                if (p) await createDb(p).catch((e) => toast(String(e), 'err'));
              }}
            >
              {t('app.newDb')}
            </button>
          </div>
        {/if}
        <div class="no-db-langs" role="group" aria-label={t('tools.set.languageLabel')}>
          {#each LOCALES as loc}
            <button
              class={[
                'btn btn-sm btn-keycap',
                { 'btn-au': i18n.locale === loc.code, 'btn-active': i18n.locale === loc.code },
              ]}
              onclick={() => setLocale(loc.code)}
            >
              {loc.nativeName}
            </button>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <!-- ── DESKTOP: unified full-width top bar with manila tabs on right ──── -->
    <div class="desk-top hide-compact" bind:this={deskTopEl}>
      <div class="desk-actions" bind:this={deskActionsEl}>
        <button
          class="logo"
          onclick={() => {
            app.toolsOpen = false;
            app.curWord = null;
            app.editing = false;
            setTab('words');
            app.panel = 'welcome';
            app.searchQ = '';
            applyFilter();
          }}
          title={t('app.title')}
        >
          <Icon name="logo" size={20} />
          <span class="logo-text">LOD</span>
        </button>
        <div class="hdr-sep"></div>
        <div class="sb-nav">
          <button
            class="btn btn-ic btn-keycap"
            onclick={goBack}
            disabled={!canGoBack()}
            title={t('nav.back')}
          >
            <Icon name="arrow-left" size={18} />
          </button>
          <button
            class="btn btn-ic btn-keycap"
            onclick={goForward}
            disabled={!canGoForward()}
            title={t('nav.forward')}
          >
            <Icon name="arrow-right" size={18} />
          </button>
        </div>
        {#if app.tab === 'words' && !app.toolsOpen}
          <div class="desk-search">
            <SearchControls />
          </div>
        {/if}
      </div>
      <nav
        class={['main-tabs', { compact: deskTabsCompact }]}
        aria-label={t('app.title')}
        bind:this={mainTabsEl}
      >
        <div class="mtab-group">
          {#if app.toolsOpen && !isMobile}
            {#each TOOLS_TABS as [tabKey, icon, labelKey]}
              <button
                type="button"
                class={['mtab', { on: app.toolsTab === tabKey }]}
                onclick={() => (app.toolsTab = tabKey)}
                title={t(labelKey)}
              >
                <Icon name={icon} size={14} />
                <span>{t(labelKey)}</span>
              </button>
            {/each}
          {:else if app.panel === 'help' && !isMobile}
            <button type="button" class="mtab on" title={t('sidebar.helpTitle')}>
              <Icon name="help" size={14} />
              <span>{t('sidebar.help')}</span>
            </button>
          {:else}
            {#each TABS as [tabKey, icon, labelKey]}
              <button
                type="button"
                class={['mtab', { on: app.tab === tabKey }]}
                onclick={() => {
                  app.toolsOpen = false;
                  setTab(tabKey);
                }}
                title={t(labelKey)}
              >
                <Icon name={icon} size={14} />
                <span>{t(labelKey)}</span>
              </button>
            {/each}
          {/if}
        </div>
      </nav>
    </div>

    <!-- ── DESKTOP: side-by-side layout ────────────────────────────────────── -->
    <!-- ── MOBILE:  split-pane (list top / detail bottom) ──────────────────── -->
    <div
      class={[
        'workspace',
        {
          'tab-panel':
            app.tab === 'types' ||
            app.tab === 'authors' ||
            app.panel === 'help' ||
            (app.toolsOpen && !isMobile) ||
            (isMobile && app.editing),
        },
      ]}
    >
      <!-- Desktop sidebar / Mobile top pane (word list) -->
      {#if isMobile && app.panel === 'help'}
        <!-- Mobile fullscreen panel: hide sidebar -->
      {:else}
        <div
          class={['sb-wrap', { 'mob-collapsed': isMobile && app.mobileListCollapsed }]}
          style={isMobile && app.mobileListCollapsed
            ? 'height: auto; min-height: 0;'
            : isMobile
              ? `height: ${mobileSplitHeight}%`
              : 'height: 100%'}
        >
          <Sidebar />
          <footer class="sb-footer hide-compact">
            {#if canNew && !(app.toolsOpen && !isMobile)}
              <button
                type="button"
                class="btn btn-ic btn-keycap btn-g"
                onclick={handleNew}
                title={newLabel()}
              >
                <Icon name="plus" size={18} />
              </button>
            {/if}
            {#if app.isAdmin}
              <button
                class={['btn btn-ic btn-keycap', { 'btn-active': !app.readonly }]}
                onclick={toggleReadonly}
                title={app.readonly ? t('nav.readonlyMode') : t('nav.editMode')}
              >
                {#if app.readonly}<Icon name="read-mode" size={18} />{:else}<Icon
                    name="edit-mode"
                    size={18}
                  />{/if}
              </button>
            {/if}
            <button
              type="button"
              class={[
                'btn btn-ic btn-keycap',
                { 'btn-active': !app.toolsOpen && app.panel === 'help' },
              ]}
              onclick={() => {
                app.toolsOpen = false;
                if (app.panel === 'help') {
                  closeHelp();
                } else {
                  app.editing = false;
                  app.panel = 'help';
                }
              }}
              title={t('sidebar.helpTitle')}
            >
              <Icon name="help" size={18} />
            </button>
            <button
              type="button"
              class={['btn btn-ic btn-keycap', { 'btn-active': app.themeMode === 'system' }]}
              onclick={toggleTheme}
              title={t('nav.toggleTheme')}
            >
              <Icon
                name={app.themeMode === 'light'
                  ? 'sun'
                  : app.themeMode === 'dark'
                    ? 'moon'
                    : 'theme'}
                size={18}
              />
            </button>
            <button
              type="button"
              class={['btn btn-ic btn-keycap', { 'btn-active': app.toolsOpen }]}
              onclick={() => (app.toolsOpen = !app.toolsOpen)}
              title={t('nav.toolsSettings')}
            >
              <Icon name="settings" size={18} />
            </button>
          </footer>
        </div>
      {/if}

      <!-- Mobile split separator -->
      {#if app.panel !== 'help'}
        <button
          class={['mobile-split-sep show-compact', { drag: draggingSplit }]}
          type="button"
          onmousedown={mobileSplitStart}
          ontouchstart={mobileSplitStart}
          aria-label={t('app.resizePanels')}
        ></button>
      {/if}

      <!-- Desktop main / Mobile bottom pane (word detail) -->
      <div class="main-sheet">
        <main
          class={[
            'main-content',
            {
              'mob-detail-empty':
                !app.toolsOpen &&
                !app.curWord &&
                app.loadingWordId === null &&
                app.panel === 'welcome',
            },
          ]}
        >
          {#if app.toolsOpen && !isMobile}
            <ToolsDrawer embedded={true} />
          {:else if app.panel === 'welcome' && !app.loadingWordId}
            <div class="empty mob-empty-hint">
              <div class="empty-icon">
                {#if app.tab === 'events'}
                  <Icon name="events" size={36} />
                {:else}
                  <Icon name="words" size={36} />
                {/if}
              </div>
              {#if app.tab === 'events'}
                <h3>{t('empty.selectEvent')}</h3>
              {:else if app.tab === 'types'}
                <h3>{t('empty.types')}</h3>
              {:else if app.tab === 'authors'}
                <h3>{t('empty.authors')}</h3>
              {:else}
                <h3>{t('empty.selectWord')}</h3>
              {/if}
            </div>
          {:else if app.panel === 'word' && app.curWord}
            <WordDetail word={app.curWord} loading={false} />
          {:else if app.panel === 'word-form'}
            <WordForm />
          {:else if app.panel === 'event' && app.curEvent}
            <EventDetail event={app.curEvent} />
          {:else if app.panel === 'event-form'}
            <EventForm />
          {:else if app.panel === 'types'}
            <TypesPanel />
          {:else if app.panel === 'authors'}
            <AuthorsPanel />
          {:else if app.panel === 'help'}
            <HelpPanel />
          {/if}
        </main>
      </div>
    </div>

    <!-- ── MOBILE BOTTOM TAB BAR ─────────────────────────────────────────── -->
    <div class="mob-bar show-compact">
      <!-- Utility buttons only on mobile -->
      <div class="mb-inner">
        {#if app.dbOpen}
          <div class="mb-left">
            <button
              class="mb-btn btn-keycap"
              onclick={goBack}
              disabled={!canGoBack()}
              title={t('nav.back')}
              aria-label={t('nav.back')}
            >
              <Icon name="arrow-left" size={18} />
            </button>
            <button
              class="mb-btn btn-keycap"
              onclick={goForward}
              disabled={!canGoForward()}
              title={t('nav.forward')}
              aria-label={t('nav.forward')}
            >
              <Icon name="arrow-right" size={18} />
            </button>
          </div>
          <div class="mb-spacer"></div>
        {/if}
        {#if canNew}
          <button class="mb-btn btn-keycap btn-g" onclick={handleNew} title={t('nav.new')}>
            <Icon name="plus" size={18} />
          </button>
          <div class="mb-spacer"></div>
        {/if}
        <div class="mb-right">
          {#if app.isAdmin}
            <button
              class={['mb-btn btn-keycap', { 'btn-active': !app.readonly }]}
              onclick={toggleReadonly}
              title={app.readonly ? t('nav.readonlyMode') : t('nav.editMode')}
            >
              {#if app.readonly}<Icon name="read-mode" size={18} />{:else}<Icon
                  name="edit-mode"
                  size={18}
                />{/if}
            </button>
          {/if}
          <button
            class={['mb-btn btn-keycap', { 'btn-active': app.panel === 'help' }]}
            onclick={() => {
              if (app.panel === 'help') {
                closeHelp();
              } else {
                app.panel = 'help';
                app.mobileShowList = false;
              }
            }}
            title={t('sidebar.helpTitle')}
          >
            <Icon name="help" size={18} />
          </button>
          <button
            class={['mb-btn btn-keycap', { 'btn-active': app.themeMode === 'system' }]}
            onclick={toggleTheme}
            title={t('nav.theme')}
          >
            <Icon
              name={app.themeMode === 'light' ? 'sun' : app.themeMode === 'dark' ? 'moon' : 'theme'}
              size={18}
            />
          </button>
          <button
            class={['mb-btn btn-keycap', { 'btn-active': app.toolsOpen }]}
            onclick={() => (app.toolsOpen = !app.toolsOpen)}
            title={t('nav.tools')}
          >
            <Icon name="settings" size={18} />
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- ── NEW ITEM BOTTOM SHEET (compact mode) ── -->
  {#if newSheetOpen}
    <button
      class="sheet-backdrop"
      onclick={() => (newSheetOpen = false)}
      aria-label={t('app.close')}
    ></button>
    <div class="new-sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">{t('app.createNewTitle')}</div>
      {#each sheetItems as item}
        <button
          class="sheet-item"
          onclick={() => {
            newSheetOpen = false;
            item.action();
          }}
        >
          <span class="sheet-item-icon"><Icon name={item.icon} size={20} /></span>
          <span class="sheet-item-label">{t(item.labelKey)}</span>
        </button>
      {/each}
    </div>
  {/if}

  <!-- Debug Panel - placed before ToolsDrawer so it appears below it -->
  {#if app.debugVisible}
    <div class="debug-panel">
      <div class="debug-header">
        <span class="debug-title">{t('debug.title')}</span>
        <div class="debug-acts">
          <button type="button" class="btn btn-sm btn-keycap" onclick={() => (app.debugLog = [])}>
            {t('debug.clear')}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-keycap"
            onclick={() => (app.debugVisible = false)}
          >
            {t('debug.hide')}
          </button>
        </div>
      </div>
      <div class="debug-content">
        {#if app.debugLog.length === 0 && !app.impResult}
          <div class="debug-line" style="opacity: 0.6">{t('debug.empty')}</div>
        {/if}
        {#each app.debugLog as line}
          <div class="debug-line">{line}</div>
        {/each}
        {#if app.impResult}
          <div class="debug-section">
            <div class="debug-line debug-section-title">{t('debug.importResult')}</div>
            <div class="debug-line">{t('debug.words', { count: app.impResult.words })}</div>
            <div class="debug-line">
              {t('debug.definitions', { count: app.impResult.definitions })}
            </div>
            <div class="debug-line">{t('debug.events', { count: app.impResult.events })}</div>
            <div class="debug-line">{t('debug.types', { count: app.impResult.types })}</div>
            <div class="debug-line">{t('debug.authors', { count: app.impResult.authors })}</div>
            <div class="debug-line">{t('debug.settings', { count: app.impResult.settings })}</div>
            <div class="debug-line">{t('debug.errors', { count: app.impResult.errors })}</div>
            <div class="debug-line">
              {t('debug.skippedRows', { count: app.impResult.skipped_rows })}
            </div>
            {#if app.impResult.messages.length > 0}
              <div class="debug-line debug-section-title">{t('debug.messages')}</div>
              {#each app.impResult.messages as msg}
                <div class="debug-line">{msg}</div>
              {/each}
            {/if}
          </div>
        {/if}
      </div>
    </div>
  {/if}

  {#if app.toolsOpen && isMobile}<ToolsDrawer />{/if}
  <Toast />
  <ConfirmDeleteModal />
  <SyncConflictModal />
</div>

<style>
  :global(*, *::before, *::after) {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    -webkit-tap-highlight-color: transparent;
  }
  :global(.theme-switching *, .theme-switching *::before, .theme-switching *::after) {
    transition: none !important;
  }
  :global(.hidden) {
    display: none !important;
  }
  :global(html, body) {
    height: 100%;
    overflow: hidden;
    font-family: var(--font-mono);
    font-feature-settings:
      'zero' 1,
      'ss01' 1;
    font-variant-ligatures: contextual;
  }
  :global(input, textarea) {
    caret-color: var(--gold);
  }
  :global(::selection) {
    background: var(--gold);
    color: var(--bg);
  }
  :global(body::before) {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: var(--z-overlay-fx);
    opacity: 0.009;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 128 128' xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  }
  @media (prefers-reduced-motion: reduce) {
    :global(*, *::before, *::after) {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
  @media (forced-colors: active) {
    :global(:focus-visible) {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }
  }
  @media (pointer: coarse) {
    :global(input, textarea, select) {
      font-size: 1rem;
    }
  }
  :global(::-webkit-scrollbar) {
    width: 4px;
    height: 4px;
  }
  :global(::-webkit-scrollbar-track) {
    background: transparent;
  }
  :global(::-webkit-scrollbar-thumb) {
    background: var(--border2);
    border-radius: 2px;
  }

  /*
   * Design tokens (colors, spacing, radii, typography, z-index, motion, keycap geometry)
   * are generated from tokens/*.json into src/styles/generated/*.css via `npm run tokens:build`
   * and imported in src/main.ts.
   */
  @media (max-width: 640px) {
    :global(:root) {
      --sec-h: 38px;
    }
  }

  /* ── Buttons (3-token formula: --_c, --_g, --_d) ── */
  :global(.btn) {
    --_c: var(--text);
    --_g: var(--surf3);
    --_d: color-mix(in srgb, var(--text2) 55%, transparent);

    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--gap-xs);
    height: 28px;
    padding: 0 0.6rem;
    font-family: inherit;
    font-size: var(--fs-sm);
    font-weight: 500;
    line-height: 1;
    color: var(--_c);
    background: var(--_g);
    border: 1px solid var(--_d);
    border-radius: var(--r-md);
    background-clip: padding-box;
    cursor: pointer;
    white-space: nowrap;
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast),
      transform 80ms;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }
  :global(.btn:focus-visible) {
    outline: none;
    box-shadow: var(--focus-ring);
  }
  :global(.btn:hover:not(:disabled)) {
    background: color-mix(in srgb, var(--_c) 16%, transparent);
    border-color: var(--_c);
  }
  :global(.btn:active:not(:disabled)) {
    transform: scale(0.97);
  }
  :global(.btn:disabled) {
    color: var(--text3);
    background: transparent;
    border-color: transparent;
    opacity: 0.65;
    cursor: default;
  }
  :global(.btn-g) {
    --_c: var(--green);
    --_g: var(--green-g);
    --_d: var(--green-d);
  }
  :global(.btn-au) {
    --_c: var(--gold);
    --_g: var(--gold-g);
    --_d: var(--gold-d);
  }
  :global(.btn-r) {
    --_c: var(--red);
    --_g: var(--red-g);
    --_d: var(--red-d);
  }
  :global(.btn-ghost) {
    --_c: var(--text2);
    --_g: transparent;
    --_d: transparent;
  }
  :global(.btn-ghost:hover:not(:disabled)) {
    color: var(--text);
    background: color-mix(in srgb, var(--text) 8%, transparent);
    border-color: var(--border3);
  }
  :global(.btn-ghost.btn-r:hover:not(:disabled)) {
    color: var(--red);
    background: var(--red-g);
    border-color: var(--red-d);
  }
  :global(.btn-active) {
    color: var(--gold) !important;
  }
  :global(.btn-ic:active:not(:disabled)),
  :global(.btn-icon:active:not(:disabled)),
  :global(.btn-icon-sm:active:not(:disabled)) {
    transform: translateY(1px);
  }
  :global(.btn-keycap) {
    --_kc: var(--gold);
    --_kd: var(--gold-d);
    --_kg: var(--gold-g);
    margin: 0 0 2px 0;
    border: 1px solid var(--border2);
    border-radius: var(--r-lg);
    background: var(--surf2);
    color: var(--text2);
    background-clip: padding-box;
    box-shadow: 0 2px 0 var(--border3);
    transition:
      background var(--tr-phosphor),
      border-color var(--tr-phosphor),
      color var(--tr-phosphor),
      transform 360ms cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow var(--tr-phosphor);
  }
  :global(.btn-keycap.btn-au) {
    --_kc: var(--gold);
    --_kd: var(--gold-d);
    --_kg: var(--gold-g);
    color: var(--gold);
    background: var(--gold-g);
    border-color: var(--gold-d);
    box-shadow: 0 2px 0 var(--gold-d);
  }
  :global(.btn-keycap.btn-r) {
    --_kc: var(--red);
    --_kd: var(--red-d);
    --_kg: var(--red-g);
  }
  :global(.btn-keycap.btn-g) {
    --_kc: var(--green);
    --_kd: var(--green-d);
    --_kg: var(--green-g);
    color: var(--green);
    background: var(--green-g);
    border-color: var(--green-d);
    box-shadow: 0 2px 0 var(--green-d);
  }
  :global(.btn-keycap:hover:not(:disabled)) {
    color: var(--text);
    background: var(--surf3);
    border-color: var(--border3);
    box-shadow: 0 2px 0 var(--_kd);
    transition-duration: 90ms;
  }
  :global(.btn-keycap.btn-au:hover:not(:disabled)) {
    color: var(--gold);
    border-color: var(--gold);
    box-shadow:
      0 2px 0 var(--gold),
      0 0 6px color-mix(in srgb, var(--gold) 16%, transparent);
  }
  :global(.btn-keycap.btn-g:hover:not(:disabled)) {
    color: var(--green);
    border-color: var(--green);
    box-shadow:
      0 2px 0 var(--green),
      0 0 6px color-mix(in srgb, var(--green) 16%, transparent);
  }
  :global(.btn-keycap[aria-pressed='true']),
  :global(.btn-keycap.btn-active) {
    color: var(--_kc);
    background: var(--_kg);
    border-color: var(--_kd);
    box-shadow:
      0 2px 0 var(--_kd),
      0 0 6px color-mix(in srgb, var(--_kc) 12%, transparent);
    transition:
      background 220ms ease-out,
      border-color 220ms ease-out,
      color 220ms ease-out,
      transform 140ms cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 220ms ease-out;
  }
  :global(.btn-keycap[aria-pressed='true']:hover:not(:disabled)),
  :global(.btn-keycap.btn-active:hover:not(:disabled)) {
    color: var(--_kc);
    border-color: var(--_kd);
    box-shadow:
      0 2px 0 var(--_kc),
      0 0 7px color-mix(in srgb, var(--_kc) 16%, transparent);
  }
  :global(.btn-keycap:disabled) {
    color: color-mix(in srgb, var(--text3) 65%, transparent);
    background: color-mix(in srgb, var(--surf2) 55%, transparent);
    border-color: var(--border2);
    box-shadow: 0 1px 0 var(--border);
    transform: translateY(1px);
    opacity: 1;
    cursor: not-allowed;
  }
  :global(.btn-keycap:active:not(:disabled)),
  :global(.btn-keycap.btn-active:active:not(:disabled)),
  :global(.btn-keycap[aria-pressed='true']:active:not(:disabled)),
  :global(.btn-keycap.btn-au:active:not(:disabled)),
  :global(.btn-keycap.btn-g:active:not(:disabled)) {
    transform: translateY(1.5px);
    box-shadow:
      0 0.5px 0 var(--_kd),
      0 0 8px color-mix(in srgb, var(--_kc) 20%, transparent);
    transition-duration: 45ms;
  }
  @media (hover: none) {
    :global(
      .btn-keycap:hover:not(:disabled):not(.btn-active):not([aria-pressed='true']):not(.btn-g)
    ) {
      color: var(--text2);
      background: var(--surf2);
      border-color: var(--border2);
      box-shadow: 0 2px 0 var(--border3);
    }
    :global(.btn-keycap.btn-active:hover:not(:disabled)),
    :global(.btn-keycap[aria-pressed='true']:hover:not(:disabled)) {
      box-shadow:
        0 2px 0 var(--_kd),
        0 0 6px color-mix(in srgb, var(--_kc) 12%, transparent);
    }
  }
  /*
   * ── Button size tokens (design system) ─────────────────────────────────
   * Base unit: 28px (desktop) / 40px (mobile touch targets)
   *
   * .btn          — text button  h:28  pad:0 0.55rem
   * .btn-ic       — square icon  28×28  (use this for ALL icon-only buttons)
   * .btn-ic     — alias for .btn-ic (legacy compat)
   * .btn-ic  — same as .btn-ic (legacy compat, do NOT add new uses)
   * .btn-sm       — same height as .btn, narrower pad (legacy compat)
   * .btn-lg       — larger action h:36  pad:0 1rem
   * ─────────────────────────────────────────────────────────────────────── */
  :global(.btn-ic),
  :global(.btn-icon),
  :global(.btn-icon-sm) {
    width: 32px;
    height: 32px;
    padding: 0;
    gap: 0;
    flex-shrink: 0;
    box-sizing: border-box;
  }
  :global(.btn-ic.btn-keycap) {
    width: var(--kc-hdr-w);
    height: var(--kc-hdr-h);
  }
  :global(.btn-sm) {
    height: 26px;
    padding: 0 0.48rem;
    font-size: var(--fs-xs);
  }
  :global(.btn-lg) {
    height: 36px;
    padding: 0 1rem;
    font-size: var(--fs-md);
  }
  @media (max-width: 640px) {
    :global(.btn.btn-ic),
    :global(.btn.btn-icon),
    :global(.btn.btn-icon-sm) {
      width: 36px !important;
      height: 36px !important;
      padding: 0 !important;
      gap: 0 !important;
      box-sizing: border-box !important;
    }
    :global(.btn.btn-ic.btn-keycap) {
      width: var(--kc-hdr-w) !important;
      height: var(--kc-hdr-h) !important;
    }
    :global(.btn) {
      height: 30px;
    }
    :global(.btn-sm) {
      height: 30px;
    }
    :global(.btn-lg) {
      height: 44px;
    }
  }

  /* ── Forms ── */
  :global(.fi, .fsel, .fta) {
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    color: var(--text);
    padding: 0 0.55rem;
    border-radius: var(--r-lg);
    font-family: inherit;
    font-size: var(--fs-base);
    outline: none;
    -webkit-appearance: none;
    appearance: none;
    transition: border-color 140ms;
    width: 100%;
    height: 2.1rem;
  }
  :global(.fta) {
    height: auto;
    padding: 0.45rem 0.55rem;
    min-height: 64px;
    resize: vertical;
  }
  :global(.fi.dirty, .fsel.dirty, .fta.dirty) {
    border-color: var(--gold-d);
  }
  :global(.fi:focus, .fsel:focus, .fta:focus) {
    border-color: var(--gold);
  }
  :global(input:-webkit-autofill),
  :global(input:-webkit-autofill:hover),
  :global(input:-webkit-autofill:focus),
  :global(textarea:-webkit-autofill),
  :global(select:-webkit-autofill) {
    -webkit-text-fill-color: var(--text);
    -webkit-box-shadow: 0 0 0 1000px var(--inp-bg) inset;
    box-shadow: 0 0 0 1000px var(--inp-bg) inset;
    caret-color: var(--text);
    transition: background-color 5000s ease-in-out 0s;
  }
  :global(.fsel) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%238a7e6c'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 8px center;
    background-size: 8px 5px;
    padding-right: 24px;
  }
  :global(.fsel option) {
    background: var(--surf2);
  }
  :global(.fg) {
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
    min-width: 0;
  }
  :global(.fg label) {
    font-size: var(--fs-label);
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.09em;
  }
  :global(.form-row) {
    display: grid;
    gap: var(--gap-sm);
    margin-bottom: 0.44rem;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  }
  :global(.form-actions) {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-sm);
    margin-top: 0.65rem;
    padding-top: 0.65rem;
    padding-bottom: calc(var(--mob-bar-h, 56px) + env(safe-area-inset-bottom, 0px) + 0.5rem);
    border-top: 1px solid var(--border);
  }
  @media (min-width: 641px) {
    :global(.form-actions) {
      padding-bottom: 0;
    }
  }

  /* ── Shared tokens ── */
  :global(.sec) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 28px;
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--border);
  }
  :global(.sec-title) {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }
  :global(.data-table) {
    width: 100%;
    max-width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-base);
    table-layout: fixed;
  }
  :global(.data-table th),
  :global(.data-table td) {
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  :global(.data-table th) {
    text-align: left;
    padding: 0.28rem 0.52rem;
    font-size: var(--fs-label);
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    border-bottom: 1px solid var(--border);
  }
  :global(.data-table td) {
    padding: 0.3rem 0.52rem;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }
  :global(.data-table tr:last-child td) {
    border-bottom: none;
  }
  :global(.data-table tr:hover td) {
    background: var(--surf2);
  }
  :global(.td-name) {
    color: var(--gold);
    font-weight: 600;
    font-size: var(--fs-base);
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  :global(.td-sub) {
    color: var(--text2);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  :global(.row-acts) {
    opacity: 0;
    display: flex;
    gap: 0.15rem;
    justify-content: flex-end;
    transition: opacity 140ms;
    flex-shrink: 0;
  }
  :global(.data-table tr:hover .row-acts) {
    opacity: 1;
  }
  :global(.badge) {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px 6px;
    border-radius: var(--r-sm);
    font-size: var(--fs-label);
  }
  :global(.bd-afx) {
    background: var(--green-g);
    border: 1px solid var(--green-d);
    color: var(--green);
    cursor: pointer;
  }
  :global(.bd-spell) {
    background: var(--teal-g);
    border: 1px solid var(--teal-d);
    color: var(--teal);
  }
  /* ─ Meta chip labels (used in WordDetail, EventDetail) ─ */
  :global(.mc-lbl) {
    font-size: var(--fs-label);
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    font-weight: 600;
    line-height: 1.2;
  }
  :global(.mc-val) {
    font-size: var(--fs-sm);
    color: var(--text);
    font-weight: 600;
    line-height: 1.3;
  }
  /* ─ Section divider row (unified zero-jump height across read-only & edit) ─ */
  :global(.sec-row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: var(--sec-h);
    padding: 0;
    border-bottom: 1px solid var(--border);
    margin-top: var(--sp-2);
  }
  /* ─ Inline form panel ─ */
  :global(.inline-form) {
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.6rem 0.75rem;
    margin: 0.35rem 0;
  }
  :global(.if-title) {
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--text2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 0.5rem;
  }
  :global(.kw) {
    color: var(--teal);
    font-style: italic;
  }
  :global(.xref) {
    color: var(--blue);
    text-decoration: underline;
    text-decoration-style: dotted;
    cursor: pointer;
  }
  :global(.xref:hover) {
    color: var(--gold);
  }
  :global(.empty) {
    text-align: center;
    padding: 4rem 2rem;
    color: var(--text3);
  }
  :global(.empty-icon) {
    font-size: 2rem;
    margin-bottom: 0.6rem;
  }
  :global(.empty h3) {
    font-size: var(--fs-md);
    font-weight: 600;
    color: var(--text2);
    margin-bottom: 0.25rem;
  }
  :global(.empty p) {
    font-size: var(--fs-sm);
  }
  :global(.modal-overlay) {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    z-index: var(--z-modal);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }
  :global(.modal) {
    background: var(--surf);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 1.3rem 1.5rem;
    width: 100%;
    max-width: 420px;
    box-shadow: 0 8px 32px var(--shd-lg);
  }
  :global(.modal-title) {
    font-size: var(--fs-md);
    font-weight: 700;
    color: var(--text);
    margin-bottom: 0.4rem;
  }
  :global(.modal-body) {
    font-size: var(--fs-base);
    color: var(--text2);
    margin-bottom: 0.85rem;
    line-height: 1.6;
  }
  :global(.modal-actions) {
    display: flex;
    gap: var(--gap-sm);
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  :global([data-ro] .edit-only) {
    display: none !important;
  }
  :global(.edit-fade) {
    transition:
      opacity 160ms ease,
      visibility 0s;
  }
  :global([data-ro] .edit-fade) {
    opacity: 0;
    pointer-events: none;
    visibility: hidden;
    transition:
      opacity 160ms ease,
      visibility 0s linear 160ms;
  }

  /* ── Shell ── */
  .app {
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    color: var(--text);
    font-size: 14px;
    line-height: 1.6;
    overflow: hidden;
  }

  /*
   * Smart bars — DISABLED.
   * Panels are now always visible on mobile.
   */
  @media (max-width: 640px) {
    .app {
      height: 100dvh;
    }

    /* Top bar: normal layout (no auto-hide) */
    .top-bar {
      background: var(--bg);
      position: relative;
      flex-shrink: unset;
    }

    /* Bottom bar: normal layout (no auto-hide) */

    /* Workspace: normal layout (no auto-hide) */
    .workspace {
      flex: 1;
      padding-bottom: calc(var(--mob-bar-h, 56px) + env(safe-area-inset-bottom, 0px));
    }
  }

  /* ── Responsive breakpoints ─────────────────────────────────────────────── */
  /* compact = width < 640px (phones in portrait) */
  @media (max-width: 640px) {
    .hide-compact {
      display: none !important;
    }
    .show-compact {
      display: flex !important;
    }
  }
  @media (min-width: 641px) {
    .show-compact {
      display: none !important;
    }
  }

  .top-bar {
    background: var(--sb-bg);
    border-bottom: none;
    padding: env(safe-area-inset-top, 0px) var(--pad-x) 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: calc(48px + env(safe-area-inset-top, 0px));
    flex-shrink: 0;
    gap: var(--gap-xs);
  }
  .tbl {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    min-width: 0;
    flex: 1; /* take remaining space so tbr stays right */
    overflow-x: clip;
    overflow-y: visible;
    padding: 6px 0;
    margin: -2px 0;
  }
  .tbr {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    flex-shrink: 0;
  }
  @media (max-width: 640px) {
    .tbr {
      display: none;
    }
  }
  /* Header separator (between logo and tabs) */
  .hdr-sep {
    width: 1px;
    height: 18px;
    background: var(--border2);
    flex-shrink: 0;
    margin: 0 0.25rem;
  }
  /* ── Header tabs (desktop) ── */
  .header-tabs {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    flex-shrink: 0;
  }
  .htab {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    height: var(--kc-hdr-h);
    padding: 0 0.65rem;
    cursor: pointer;
    font-family: inherit;
    font-size: var(--fs-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }
  .logo {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
    font-size: var(--fs-md);
    font-weight: 700;
    color: var(--gold);
    cursor: pointer;
    letter-spacing: 0.04em;
    flex-shrink: 0;
    user-select: none;
    background: none;
    border: none;
    padding: 0;
    font-family: inherit;
    height: auto;
    min-height: unset;
    white-space: nowrap;
  }
  .logo-text {
    line-height: 1;
  }
  .logo:hover {
    color: var(--text);
  }

  /* Mobile split separator - hidden on desktop by default */
  .mobile-split-sep {
    display: none;
  }

  /* ── Mobile bottom bar ─────────────────────────────────────────────────── */
  .mob-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    /* Height mirrors top bar: fixed content area + safe-area offset */
    height: calc(var(--mob-bar-h, 56px) + env(safe-area-inset-bottom, 0px));
    background: var(--bg);
    border-top: none;
    display: none; /* toggled by .show-compact */
    align-items: flex-start; /* buttons sit at top of bar, safe area below */
    z-index: var(--z-drawer);
  }
  .mb-inner {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
    height: var(--mob-bar-h, 56px); /* content zone only, excludes safe area */
    gap: var(--gap-sm);
    /* Match top bar horizontal padding exactly */
    padding: 0 max(var(--pad-x), env(safe-area-inset-right, var(--pad-x))) 0
      max(var(--pad-x), env(safe-area-inset-left, var(--pad-x)));
  }
  .mb-spacer {
    flex: 1;
  }
  .mb-left {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
  }
  .mb-right {
    display: flex;
    align-items: center;
    gap: var(--gap-xs);
  }
  /*
   * .mb-btn — exactly mirrors .btn.btn-ic.btn-ghost from the top bar.
   * Same size (36×36 on mobile), same border/bg/color tokens, same transitions.
   * Active state uses gold (matching .btn-active).
   */
  .mb-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: var(--kc-hdr-w);
    height: var(--kc-hdr-h);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }
  /* vertical divider between tabs and utils - removed */

  .no-db {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }
  .no-db-inner {
    text-align: center;
    max-width: 380px;
  }
  .no-db-icon {
    font-size: 3rem;
    margin-bottom: 1rem;
  }
  .no-db-inner h1 {
    font-size: var(--fs-lg);
    font-weight: 700;
    color: var(--text);
    margin-bottom: 0.5rem;
  }
  .no-db-inner p {
    font-size: var(--fs-base);
    color: var(--text2);
    margin-bottom: 1.4rem;
    line-height: 1.65;
  }
  .no-db-btns {
    display: flex;
    gap: var(--gap-sm);
    justify-content: center;
    flex-wrap: wrap;
  }
  .no-db-langs {
    display: flex;
    gap: var(--gap-sm);
    justify-content: center;
    margin-top: 1.25rem;
  }

  /* ── Desktop workspace: sidebar left, main right ── */
  .workspace {
    flex: 1;
    display: flex;
    overflow: hidden;
    min-height: 0;
  }
  @media (min-width: 641px) {
    .workspace {
      gap: 6px;
    }
  }
  .sb-wrap {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    height: 100%;
    min-height: 0;
  }
  .sb-wrap > :global(.sb) {
    flex: 1;
    min-height: 0;
  }
  .sb-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--gap-xs);
    padding: var(--sp-2) var(--pad-x);
    flex-shrink: 0;
    background: var(--sb-bg);
  }
  .main-sheet {
    display: contents;
  }
  .main-content {
    flex: 1;
    overflow-y: auto;
    padding: 1.25rem 1.5rem;
    min-width: 0;
  }
  @media (min-width: 641px) {
    .top-bar {
      display: none !important;
    }
    .desk-top {
      position: relative;
      z-index: calc(var(--z-drawer) + 1);
      display: flex;
      align-items: flex-end;
      gap: 10px;
      height: 35px;
      padding: 0 var(--sp-2) 0 var(--pad-x);
      margin-bottom: 0;
      flex-shrink: 0;
      background: transparent;
      pointer-events: none;
    }
    .desk-actions {
      display: flex;
      align-items: center;
      align-self: flex-start;
      margin-top: 6px;
      gap: var(--gap-xs);
      height: 32px;
      width: calc(var(--sb-w, 252px) - var(--pad-x) * 2);
      min-width: fit-content;
      flex-shrink: 0;
      pointer-events: auto;
    }
    .sb-wrap {
      padding-top: 8px;
    }
    .sb-nav {
      display: flex;
      align-items: center;
      gap: var(--gap-xs);
      flex-shrink: 0;
    }
    .desk-search {
      display: flex;
      align-items: center;
      margin-left: auto;
      flex-shrink: 0;
    }
    .desk-actions .logo {
      overflow: hidden;
      max-width: 96px;
      opacity: 1;
      transform: translateX(0);
      transform-origin: left center;
      transition:
        max-width 380ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 300ms ease,
        transform 380ms cubic-bezier(0.22, 1, 0.36, 1),
        margin 380ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .desk-actions .logo-text {
      display: inline-block;
      overflow: hidden;
      white-space: nowrap;
      max-width: 48px;
      opacity: 1;
      transform: translateX(0);
      transform-origin: left center;
      transition:
        max-width 360ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 280ms ease,
        transform 360ms cubic-bezier(0.22, 1, 0.36, 1),
        margin 360ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .desk-actions .logo + .hdr-sep {
      overflow: hidden;
      opacity: 1;
      transition:
        opacity 260ms ease,
        width 340ms cubic-bezier(0.22, 1, 0.36, 1),
        margin 340ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    :global(body.sb-narrow) .desk-actions .logo-text {
      max-width: 0;
      opacity: 0;
      transform: translateX(-4px);
      margin-left: 0;
    }
    :global(body.sb-narrow) .desk-actions .logo + .hdr-sep {
      width: 0;
      opacity: 0;
      margin: 0 calc(-1 * var(--gap-xs)) 0 0;
    }
    :global(body.sb-no-logo) .desk-actions .logo {
      max-width: 0;
      opacity: 0;
      transform: translateX(-6px);
      margin: 0 calc(-1 * var(--gap-xs)) 0 0;
      pointer-events: none;
    }
    .main-sheet {
      flex: 1;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      margin: 0 var(--sp-2) var(--sp-2) 0;
    }
    /* Manila-folder tabs — Variant B from lod-design-guide.html */
    .main-tabs {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: flex-end;
      margin-left: auto;
      gap: 0;
      padding: 0;
      height: 29px;
      overflow: visible;
      flex-shrink: 0;
      pointer-events: auto;
    }
    .mtab-group {
      display: flex;
      align-items: flex-end;
      gap: 0;
      flex-shrink: 0;
    }
    .mtab {
      --tab-p: 36px;
      position: relative;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 30px;
      padding: 6px 18px 0;
      font-family: inherit;
      font-size: var(--fs-xs);
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      white-space: nowrap;
      color: var(--text2);
      background: transparent;
      border: none;
      cursor: pointer;
      transform: translateY(2px);
      clip-path: inset(0 -4px 2px -4px);
      transition:
        color 260ms ease,
        transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
        clip-path 260ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .mtab + .mtab {
      margin-left: -10px;
    }
    .main-tabs.compact .mtab span {
      display: none;
    }
    .main-tabs.compact .mtab {
      padding: 6px 18px 0;
    }
    .main-tabs.compact .mtab + .mtab {
      margin-left: -6px;
    }
    .mtab::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      background: var(--surf2);
      border: 1.5px solid var(--border2);
      border-bottom: none;
      border-radius: var(--r-lg) var(--r-lg) 0 0;
      transform: perspective(var(--tab-p)) rotateX(14deg);
      transform-origin: bottom;
      transition:
        background 280ms ease,
        border-color 280ms ease,
        box-shadow 420ms cubic-bezier(0.04, 0.92, 0.12, 1);
    }
    .mtab:hover:not(.on) {
      z-index: 2;
      color: var(--text);
    }
    .mtab:hover:not(.on)::before {
      background: var(--surf3);
      border-color: var(--border3);
    }
    .mtab:active:not(.on) {
      color: var(--gold);
      transform: translateY(3.5px);
      clip-path: inset(0 -4px 3.5px -4px);
      transition-duration: 50ms;
    }
    .mtab:active:not(.on)::before {
      border-color: var(--gold-d);
      transition-duration: 50ms;
    }
    .mtab.on {
      z-index: 5;
      height: 33px;
      padding-top: 9px;
      padding-bottom: 0;
      margin-bottom: -1px;
      transform: translateY(0);
      clip-path: inset(0 -4px -2px -4px);
      color: var(--gold);
      background: linear-gradient(var(--surf), var(--surf)) 1px 100% / calc(100% - 2px) 2px
        no-repeat;
    }
    .mtab.on::before {
      inset: 0 0 1px 0;
      background: var(--surf);
      background-clip: padding-box;
      border-color: var(--border3);
      border-top-color: transparent;
      border-bottom: none;
    }
    .mtab.on::after {
      content: '';
      position: absolute;
      inset: 0 0 1px 0;
      z-index: -1;
      pointer-events: none;
      border: 1px solid var(--gold);
      border-top-width: 3px;
      border-bottom: none;
      border-radius: var(--r-lg) var(--r-lg) 0 0;
      transform: perspective(var(--tab-p)) rotateX(14deg);
      transform-origin: bottom;
      clip-path: inset(0 0 calc(100% - 5.5px) 0 round 0 0 1.5px 1.5px);
    }
    .main-content {
      background: var(--surf);
      background-clip: padding-box;
      border: 1px solid var(--border2);
      border-radius: var(--r-lg) 0 var(--r-lg) var(--r-lg);
      margin: 0;
      transition: border-color 140ms ease;
    }
    :global(body.resizing-folder) {
      cursor: col-resize !important;
      user-select: none;
    }
    :global(body.resizing-folder) .main-content {
      border-left-color: var(--gold);
    }
    .app {
      background: var(--sb-bg);
    }
  }

  /* Collapse header tab labels to icons dynamically when space runs out */
  .header-tabs.compact .htab {
    width: var(--kc-hdr-w) !important;
    height: var(--kc-hdr-h) !important;
    padding: 0 !important;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
  }
  .header-tabs.compact .htab span {
    display: none;
  }

  /* ── Mobile workspace ───────────────────────────────────────────────────── */
  @media (max-width: 640px) {
    /* no-db screen also needs to clear the fixed top-bar */
    .no-db {
      padding-top: calc(48px + env(safe-area-inset-top, 0px) + 1rem);
    }
    .workspace {
      flex: 1;
      flex-direction: column;
      padding-top: 0;
      padding-bottom: calc(var(--mob-bar-h, 56px) + env(safe-area-inset-bottom, 0px));
    }
    /* Header mobile styles */
    .top-bar {
      gap: 4px;
    }
    .tbl {
      gap: 4px;
    }
    .hdr-sep {
      margin: 0 2px;
    }
    .header-tabs,
    .tbr,
    .mb-inner,
    .mb-left,
    .mb-right {
      gap: 4px;
    }
    /* Split-pane for words/events tabs */
    .sb-wrap {
      flex-shrink: 0;
      min-height: 44px;
      max-height: 70%;
      width: 100%;
      transition: none; /* Disable transition for smooth resize */
    }
    .mobile-split-sep {
      height: 8px;
      background: var(--border);
      cursor: row-resize;
      touch-action: none;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: background 140ms;
      border: none;
      padding: 0;
      border-radius: 0;
    }
    .mobile-split-sep:hover {
      background: var(--border2);
    }
    .mobile-split-sep.drag {
      background: color-mix(in srgb, var(--green) 45%, transparent);
    }
    .mobile-split-sep:active {
      background: var(--border3);
    }
    .mobile-split-sep::after {
      content: '';
      width: 32px;
      height: 2px;
      background: var(--text3);
      border-radius: 1px;
      transition: opacity 140ms;
    }
    .mobile-split-sep:hover::after {
      opacity: 0;
    }
    .main-content {
      flex: 1;
      padding: 1.25rem 1.5rem;
      overflow-y: auto;
      min-height: 0;
    }
    /* Hint row when nothing selected */
    .main-content.mob-detail-empty {
      flex: 0 0 auto;
      height: auto;
      min-height: 48px;
    }
    .mob-empty-hint {
      padding: var(--sp-2) var(--pad-x);
      text-align: center;
    }

    /* Types/Authors: show main content instead of sidebar */
    .workspace.tab-panel .sb-wrap {
      display: none;
    }
    .workspace.tab-panel .mobile-split-sep {
      display: none !important;
    }
    .workspace.tab-panel .main-content {
      display: block;
      flex: 1;
      padding: 1.25rem 1.5rem;
      overflow-y: auto;
      overflow-x: hidden;
      min-width: 0;
      max-width: 100%;
    }
  }
  @media (max-width: 420px) {
    .header-tabs,
    .tbr,
    .mb-inner,
    .mb-left,
    .mb-right {
      gap: 3px;
    }
    .hdr-sep {
      margin: 0 1px;
    }
  }

  /* ── New-item bottom sheet ── */
  .sheet-backdrop {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    z-index: var(--z-modal);
    animation: fade-in 150ms ease;
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  .new-sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: calc(var(--z-modal) + 1);
    background: var(--surf);
    border-top: 1px solid var(--border);
    border-radius: 16px 16px 0 0;
    padding: 0.6rem 0.75rem calc(0.75rem + env(safe-area-inset-bottom));
    box-shadow: 0 -4px 24px var(--shd-lg);
    animation: slide-up 220ms ease;
    min-height: 50vh; /* issue: stable height, no jumping between items */
    display: flex;
    flex-direction: column;
  }
  @keyframes slide-up {
    from {
      transform: translateY(100%);
    }
    to {
      transform: translateY(0);
    }
  }
  .sheet-handle {
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: var(--border2);
    margin: 0 auto 0.7rem;
  }
  .sheet-title {
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.1em;
    margin-bottom: 0.5rem;
  }
  .sheet-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.65rem 0.75rem;
    border-radius: var(--r-lg);
    cursor: pointer;
    background: transparent;
    border: 1px solid transparent;
    font-family: inherit;
    font-size: var(--fs-md);
    color: var(--text2);
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast);
    text-align: left;
    margin-bottom: 0.18rem;
  }
  .sheet-item:hover {
    background: var(--surf2);
    border-color: var(--border);
    color: var(--text);
  }
  .sheet-item-icon {
    font-size: var(--fs-lg);
    width: 24px;
    text-align: center;
    flex-shrink: 0;
  }
  .sheet-item-label {
    font-size: var(--fs-base);
    font-weight: 500;
  }

  /* Debug Panel - pushes content up instead of overlay */
  .debug-panel {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: calc(180px + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--surf);
    border-top: 1px solid var(--gold-d);
    z-index: var(--z-toast);
    display: flex;
    flex-direction: column;
  }
  .debug-header {
    display: flex;
    align-items: center;
    gap: var(--gap-sm);
    padding: 0.35rem 0.75rem;
    border-bottom: 1px solid var(--border);
    background: var(--surf2);
  }
  .debug-title {
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--gold);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .debug-acts {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: var(--gap-sm);
    flex-shrink: 0;
  }
  .debug-content {
    flex: 1;
    overflow-y: auto;
    padding: 0.35rem 0.75rem;
    font-family: var(--font-mono);
    font-size: var(--fs-label);
    line-height: 1.4;
  }
  .debug-line {
    color: var(--text2);
    white-space: pre-wrap;
    word-break: break-all;
  }
</style>
