<script lang="ts">
  import { openFilePicker, saveFileDialog, getAppVersion } from '../tauriBridge';
  import { adapter, isRemoteApiMode, isTauri } from '../api';
  import {
    getApiBase,
    getApiToken,
    normalizeApiBase,
    setApiToken,
    setCustomApiBase,
  } from '../api/httpAdapter';
  import Icon from './Icon.svelte';
  import CustomSelect from './CustomSelect.svelte';
  import RemoteUsersPanel from './RemoteUsersPanel.svelte';
  import {
    app,
    openDb,
    createDb,
    closeDb,
    getDefaultDbPath,
    getLastDbPath,
    importFiles,
    convertTextFiles,
    exportHtmlContent,
    exportHtmlToFile,
    getDefinitionLanguages,
    exportSqliteToFile,
    getLatestEvent,
    toast,
    loadDbStats,
    setPref,
    setThemeMode,
    toggleMetaField,
    toggleDefLang,
    clearDefLangs,
    rebuildFts,
    compactDb,
    loadWords,
    checkForUpdate,
    installUpdate,
    setRemoteApi,
    restoreChange,
  } from '../store.svelte';
  import { i18n, LOCALES, setLocale, t, tUnit } from '../i18n/index.svelte';
  import {
    syncState,
    hydrateSyncState,
    remoteAheadCount,
    checkSyncStatus,
    runTwoWaySync,
    resetAndResync,
  } from '../sync.svelte';
  import type { TranslationKey } from '../i18n/index.svelte';
  import type { ChangeLogItem, ImportResult } from '../../types';

  // ── Summary flash on data change (design guide: flashSaved) ──────────────
  let summaryFlash = $state(false);
  let lastSummarySig = '';

  function triggerSummaryFlash() {
    summaryFlash = false;
    requestAnimationFrame(() => {
      summaryFlash = true;
    });
  }

  const summarySig = $derived(
    app.dbOpen
      ? JSON.stringify([
          app.dbPath,
          app.wordCount,
          app.dbStats?.word_count,
          app.dbStats?.definition_count,
          app.dbStats?.event_count,
          app.dbStats?.type_count,
          app.dbStats?.author_count,
          app.dbStats?.affix_count,
          app.dbStats?.spelling_count,
          app.dbStats?.settings,
        ])
      : ''
  );

  $effect(() => {
    const sig = summarySig;
    if (!sig) {
      lastSummarySig = '';
      return;
    }
    if (!lastSummarySig) {
      lastSummarySig = sig;
      return;
    }
    if (sig !== lastSummarySig) {
      lastSummarySig = sig;
      triggerSummaryFlash();
    }
  });

  // ── App version ───────────────────────────────────────────────────────────
  let appVersion = $state('…');
  getAppVersion()
    .then((v) => (appVersion = v))
    .catch(() => (appVersion = '—'));

  // ── Import ────────────────────────────────────────────────────────────────
  let impPaths = $state<string[]>([]);
  let impNames = $state<string[]>([]);
  let impResult = $state<ImportResult | null>(null);
  let impRunning = $state(false);
  let impDownloading = $state(false);
  let impGithubUrl = $state('https://github.com/torrua/LOD/tree/master/tables');
  let impEditingIdx = $state<number | null>(null);

  // ── Text Converter ───────────────────────────────────────────────────────
  let convDir = $state('');
  let convRunning = $state(false);
  let convResult = $state<ImportResult | null>(null);

  // ── Custom API base & token for web/TMA or Desktop remote mode ───────────
  let customApiInput = $state(getApiBase());
  let apiTokenInput = $state(getApiToken());
  async function openLocalDb() {
    setRemoteApi(false);
    const localPath =
      app.currentPlatform === 'android' ? await getDefaultDbPath() : getLastDbPath();
    if (localPath) {
      await openDb(localPath).catch((e) => toast(String(e), 'err'));
    } else {
      closeDb();
    }
  }

  async function saveCustomApi() {
    const normalized = normalizeApiBase(customApiInput);
    customApiInput = normalized;
    setCustomApiBase(normalized);
    setApiToken(apiTokenInput);
    if (isTauri) {
      if (!normalized) {
        await openLocalDb();
        return;
      }
      setRemoteApi(true);
    }
    toast(t('toast.apiUpdated'), 'ok');
    await openDb('');
  }

  async function pickImport() {
    const sel = await openFilePicker({
      multiple: true,
      title: t('tools.imp.pickTitle'),
      filters: [{ name: 'LOD (txt, jsonl)', extensions: ['txt', 'jsonl'] }],
    });
    if (sel) {
      impPaths = Array.isArray(sel) ? sel : [sel];
      impNames = impPaths.map((p) => bn(p));
      impResult = null;
      convDir = '';
    }
  }
  function rmImp(p: string) {
    const idx = impPaths.indexOf(p);
    impPaths = impPaths.filter((x) => x !== p);
    if (idx >= 0) impNames = impNames.filter((_, i) => i !== idx);
  }
  function bn(p: string) {
    // Handle github:// URIs specially
    if (p.startsWith('github://')) {
      const colonIdx = p.indexOf(':', 9);
      if (colonIdx > 0) {
        return p.substring(9, colonIdx);
      }
    }
    return p.split(/[/\\]/).pop() || p;
  }

  async function downloadFromGitHub() {
    if (impDownloading) return;
    impDownloading = true;
    try {
      const urlMatch = impGithubUrl.match(/github\.com\/([^/]+)\/([^/]+)\/tree\/([^/]+)\/(.+)/);
      if (!urlMatch) {
        throw new Error(t('tools.imp.invalidGithubUrl'));
      }
      const [, owner, repo, branch, path] = urlMatch;
      const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`;
      const response = await fetch(apiUrl);
      if (!response.ok) {
        throw new Error(
          t('tools.imp.githubApiErr', { status: response.status, statusText: response.statusText })
        );
      }
      const files: { type: string; name: string; download_url: string }[] = await response.json();
      if (!Array.isArray(files)) {
        throw new Error(t('tools.imp.expectedDir'));
      }
      const txtFiles = files.filter(
        (file: { type: string; name: string; download_url: string }) =>
          file.type === 'file' && (file.name.endsWith('.txt') || file.name.endsWith('.jsonl'))
      );
      if (txtFiles.length === 0) {
        throw new Error(t('tools.imp.noTxtFiles'));
      }
      const downloadedFiles: string[] = [];
      const downloadedNames: string[] = [];
      for (const file of txtFiles) {
        try {
          const fileResponse = await fetch(file.download_url);
          if (!fileResponse.ok) {
            console.warn(`Failed to download ${file.name}: ${fileResponse.status}`);
            continue;
          }
          const content = await fileResponse.text();
          const tempPath = `github://${file.name}:${content}`;
          downloadedFiles.push(tempPath);
          downloadedNames.push(file.name);
        } catch (e) {
          console.warn(`Error downloading ${file.name}:`, e);
        }
      }
      if (downloadedFiles.length === 0) {
        throw new Error(t('tools.imp.failedDownloadAny'));
      }
      // Replace the list instead of appending to prevent duplicates on repeated clicks
      impPaths = downloadedFiles;
      impNames = downloadedNames;
      toast(
        t('tools.imp.downloadedToast', {
          count: downloadedFiles.length,
          unit: tUnit('tools.imp.file', downloadedFiles.length),
        }),
        'ok'
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast(t('tools.imp.downloadFailed', { err: msg }), 'err');
    } finally {
      impDownloading = false;
    }
  }

  function updateName(idx: number, newName: string) {
    if (!newName) return;
    impNames[idx] = newName;
    if (!impNames[idx].endsWith('.txt') && !impNames[idx].endsWith('.jsonl')) {
      impNames[idx] = `${impNames[idx]}.txt`;
    }
  }
  async function runImport() {
    if (!impPaths.length || impRunning) return;
    impRunning = true;
    impResult = null;
    convResult = null;
    try {
      const finalNames =
        impNames.length === impPaths.length
          ? impNames
          : impPaths.map((p) => {
              if (p.startsWith('content://')) {
                const decoded = decodeURIComponent(p);
                const uriParts = decoded.split('/');
                const lastPart = uriParts[uriParts.length - 1];
                const cleanName = lastPart?.split('?')[0]?.split('#')[0] || '';
                if (cleanName && (cleanName.includes('.') || cleanName.length > 10)) {
                  return cleanName;
                } else {
                  const docId = uriParts
                    .find((part) => part.includes('document'))
                    ?.split('document/')[1];
                  return docId
                    ? `file_${docId}.txt`
                    : `android_file_${Date.now()}_${impPaths.indexOf(p)}.txt`;
                }
              }
              return p.split(/[/\\]/).pop() || `file_${impPaths.indexOf(p)}.txt`;
            });
      const isAtFormat = finalNames.some((n) => {
        const base = n.replace(/\.txt$/i, '').toLowerCase();
        return base === 'words' || base === 'worddefinition';
      });
      if (isAtFormat && isTauri && app.currentPlatform !== 'android') {
        const localFile = impPaths.find(
          (p) => !p.startsWith('github://') && !p.startsWith('content://')
        );
        if (localFile) {
          convDir = localFile.replace(/[/\\][^/\\]+$/, '');
          await runConverter();
          return;
        }
      }
      const result = (await importFiles(impPaths, finalNames)) as ImportResult;
      impResult = result;
      app.impResult = result;
      toast(
        t('tools.imp.importToast', { count: impResult.words }),
        impResult.errors ? 'err' : 'ok'
      );
    } catch (e) {
      toast(String(e), 'err');
    } finally {
      impRunning = false;
    }
  }

  async function runConverter() {
    if (!convDir || convRunning) return;
    convRunning = true;
    convResult = null;
    try {
      const result = await convertTextFiles(convDir);
      convResult = result;
      app.impResult = result;
      toast(
        t('tools.imp.convertedToast', { words: result.words, defs: result.definitions }),
        result.errors ? 'err' : 'ok'
      );
    } catch (e) {
      toast(String(e), 'err');
    } finally {
      convRunning = false;
    }
  }

  // ── Export — issue #4 ─────────────────────────────────────────────────────
  // One side of the language pair is always Loglan; the other is the definition language.
  type ExportPairLang = 'loglan' | 'en' | 'ru' | 'all';
  let expEvent = $state('');
  let expEventInit = false;
  let expFrom = $state<ExportPairLang>('loglan');

  $effect(() => {
    if (!expEventInit && app.events.length > 0) {
      const latest = getLatestEvent();
      if (latest) expEvent = latest.name;
      expEventInit = true;
    }
  });
  let expTo = $state<ExportPairLang>('en');
  let lastTargetLang = 'en';
  let expRunning = $state(false);

  const expPairOptions = $derived([
    { value: 'loglan', label: t('tools.exp.loglanName') },
    { value: 'en', label: t('tools.exp.langEn') },
    { value: 'ru', label: t('tools.exp.langRu') },
    { value: 'all', label: t('tools.exp.langAll') },
  ]);

  const expLang = $derived(expFrom === 'loglan' ? expTo : expFrom);
  const expDir = $derived<'le' | 'el'>(expFrom === 'loglan' ? 'le' : 'el');

  function setExpFrom(val: string) {
    const next = val as ExportPairLang;
    if (next === 'loglan') {
      expFrom = 'loglan';
      if (expTo === 'loglan') expTo = lastTargetLang as ExportPairLang;
    } else {
      lastTargetLang = next;
      expFrom = next;
      expTo = 'loglan';
    }
  }

  function setExpTo(val: string) {
    const next = val as ExportPairLang;
    if (next === 'loglan') {
      expTo = 'loglan';
      if (expFrom === 'loglan') expFrom = lastTargetLang as ExportPairLang;
    } else {
      lastTargetLang = next;
      expTo = next;
      expFrom = 'loglan';
    }
  }

  function swapExpPair() {
    const prevFrom = expFrom;
    expFrom = expTo;
    expTo = prevFrom;
  }

  function buildExportName(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
    const langTag = expLang.toUpperCase();
    const dir = expDir === 'el' ? `${langTag}_to_L` : `L_to_${langTag}`;
    const ev = expEvent ? `_${expEvent.replace(/\s+/g, '_')}` : '';
    return `LOD_${dir}${ev}_${date}_${time}.html`;
  }

  async function runExport() {
    if (expRunning || !app.dbOpen) return;
    const langArg = expLang === 'all' ? null : expLang;
    if (!isTauri) {
      expRunning = true;
      try {
        const html = await exportHtmlContent(expEvent || null, langArg);
        const filename = buildExportName();
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast(t('tools.exp.exportedToast', { file: filename }), 'ok');
        app.toolsOpen = false;
      } catch (e) {
        toast(String(e), 'err');
      } finally {
        expRunning = false;
      }
      return;
    }
    const dest = await saveFileDialog({
      title: t('tools.exp.saveTitle'),
      defaultPath: buildExportName(),
      filters: [{ name: 'HTML', extensions: ['html'] }],
    });
    if (!dest) return;
    expRunning = true;
    try {
      await exportHtmlToFile(dest, expEvent || null, langArg);
      toast(t('tools.exp.exportedToast', { file: bn(dest) }), 'ok');
      app.toolsOpen = false;
    } catch (e) {
      toast(String(e), 'err');
    } finally {
      expRunning = false;
    }
  }

  // ── SQLite Export (one or multiple languages) ────────────────────────────
  let sqlLangs = $state<string[]>([]);
  let sqlSelected = $state<string[]>([]);
  let sqlRunning = $state(false);

  $effect(() => {
    const dbKey = app.dbPath;
    if (app.toolsOpen && app.toolsTab === 'export' && app.dbOpen && isTauri && !isRemoteApiMode()) {
      void dbKey;
      getDefinitionLanguages()
        .then((langs) => {
          sqlLangs = langs;
          const kept = sqlSelected.filter((l) => langs.includes(l));
          sqlSelected = kept.length > 0 ? kept : [...langs];
        })
        .catch(() => {
          sqlLangs = [];
          sqlSelected = [];
        });
    }
  });

  function toggleSqlLang(lang: string) {
    sqlSelected = sqlSelected.includes(lang)
      ? sqlSelected.filter((l) => l !== lang)
      : [...sqlSelected, lang];
  }

  async function runSqliteExport() {
    if (sqlRunning) return;
    if (sqlSelected.length === 0) {
      toast(t('tools.exp.sqliteSelectOne'), 'err');
      return;
    }
    const suffix = [...sqlSelected].sort().join('_');
    const dest = await saveFileDialog({
      title: t('tools.exp.sqliteSaveTitle'),
      defaultPath: `lod_${suffix}.db`,
      filters: [{ name: 'SQLite', extensions: ['db', 'sqlite'] }],
    });
    if (!dest) return;
    sqlRunning = true;
    try {
      const count = await exportSqliteToFile(dest, [...sqlSelected]);
      toast(t('tools.exp.sqliteExportedToast', { count, file: bn(dest) }), 'ok');
    } catch (e) {
      toast(String(e), 'err');
    } finally {
      sqlRunning = false;
    }
  }

  // ── Database ──────────────────────────────────────────────────────────────
  async function handleSwitch() {
    const p = await openFilePicker({
      title: t('app.openDbTitle'),
      filters: [{ name: 'SQLite', extensions: ['db', 'sqlite', 'sqlite3'] }],
    });
    if (p) await openDb(p as string).catch((e) => toast(String(e), 'err'));
  }
  async function handleNew() {
    const p = await saveFileDialog({
      title: t('tools.db.createNewTitle'),
      defaultPath: 'loglan.db',
      filters: [{ name: 'SQLite', extensions: ['db'] }],
    });
    if (p) await createDb(p).catch((e) => toast(String(e), 'err'));
  }

  // lazy-load stats when Database tab opens
  $effect(() => {
    if (app.toolsOpen && app.toolsTab === 'database' && app.dbOpen && !app.dbStats)
      loadDbStats().catch(() => {});
  });

  // ── Database info parsing ──────────────────────────────────────────────────
  const dbInfo = $derived(() => {
    if (!app.dbStats?.settings) return null;

    const dateSetting = app.dbStats.settings.find((s) => s.key === 'date')?.value;
    const releaseSetting = app.dbStats.settings.find((s) => s.key === 'db_release')?.value;
    if (dateSetting || releaseSetting) {
      return {
        created: dateSetting || '—',
        version: releaseSetting || '—',
      };
    }

    const setting = app.dbStats.settings.find((s) => s.key === 'database_info');
    if (!setting?.value) return null;

    // Parse format: "07.10.2020 07:10:20@2@10141@4.5.8"
    const parts = setting.value.split('@');
    if (parts.length < 4) return null;

    const dateTime = parts[0]; // "07.10.2020 07:10:20"
    const version = parts[3]; // "4.5.8"

    return {
      created: dateTime,
      version,
    };
  });

  // ── Settings meta fields ──────────────────────────────────────────────────
  const META_OPTS: Array<{ key: string; labelKey: TranslationKey }> = [
    { key: 'type', labelKey: 'tools.set.meta.type' },
    { key: 'source', labelKey: 'tools.set.meta.source' },
    { key: 'year', labelKey: 'tools.set.meta.year' },
    { key: 'rank', labelKey: 'tools.set.meta.rank' },
    { key: 'match', labelKey: 'tools.set.meta.match' },
    { key: 'event', labelKey: 'tools.set.meta.event' },
    { key: 'until', labelKey: 'tools.set.meta.until' },
    { key: 'origin', labelKey: 'tools.set.meta.origin' },
  ];
  // ── Settings event filter dropdown ────────────────────────────────────────
  async function selectEventFilter(val: number | null) {
    setPref('eventFilter', val);
    await loadWords();
  }

  // ── Swipe down to close (mobile) ────────────────────────────────────────
  let _sy = 0,
    _st = 0;
  function tdTouchStart(e: TouchEvent) {
    _sy = e.touches[0]?.clientY || 0;
    _st = Date.now();
  }
  function tdTouchEnd(e: TouchEvent) {
    const dy = (e.changedTouches[0]?.clientY || 0) - _sy;
    const dt = Date.now() - _st;
    // Swipe down ≥80px in <400ms → close
    if (dt < 400 && dy > 80) app.toolsOpen = false;
  }
  const { embedded = false }: { embedded?: boolean } = $props();

  // ── Change history & trash ──────────────────────────────────────────────
  let histItems = $state<ChangeLogItem[]>([]);
  let histLoading = $state(false);
  let histFilter = $state<'all' | 'trash' | 'update' | 'create'>('all');

  async function loadHistory() {
    if (!app.dbOpen || !adapter.listChanges) {
      histItems = [];
      return;
    }
    if ((!isTauri || app.remoteApi) && !app.isAdmin) {
      histItems = [];
      return;
    }
    histLoading = true;
    try {
      histItems = await adapter.listChanges(100, null);
    } catch (e) {
      toast(String(e), 'err');
      histItems = [];
    } finally {
      histLoading = false;
    }
  }

  $effect(() => {
    void app.dbPath;
    if (isTauri && app.dbOpen && !app.remoteApi) {
      hydrateSyncState();
    }
  });

  $effect(() => {
    if (app.toolsOpen && app.toolsTab === 'history' && app.dbOpen) {
      void loadHistory();
    }
  });

  const filteredHistory = $derived(
    histItems.filter((item) => {
      if (histFilter === 'trash') return item.action === 'delete' && item.reverted_by === null;
      if (histFilter === 'update') return item.action === 'update';
      if (histFilter === 'create') return item.action === 'create';
      return true;
    })
  );

  function historyLabel(item: ChangeLogItem): string {
    const raw = item.before_json ?? item.after_json;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Record<string, Record<string, unknown> | undefined>;
        if (item.entity_type === 'word' && parsed.word?.name) return String(parsed.word.name);
        if (item.entity_type === 'definition' && parsed.definition?.body) {
          const b = String(parsed.definition.body);
          return b.length > 56 ? `${b.slice(0, 56)}…` : b;
        }
        if (item.entity_type === 'event' && parsed.event?.name) return String(parsed.event.name);
        if (item.entity_type === 'type' && parsed.type?.type) return String(parsed.type.type);
        if (item.entity_type === 'author' && parsed.author?.abbreviation) {
          return String(parsed.author.abbreviation);
        }
      } catch {
        // fallback below
      }
    }
    return `#${item.entity_id}`;
  }

  function historyEntityName(entityType: ChangeLogItem['entity_type']): string {
    const keyMap: Record<ChangeLogItem['entity_type'], TranslationKey> = {
      word: 'tools.hist.entityWord',
      definition: 'tools.hist.entityDefinition',
      event: 'tools.hist.entityEvent',
      type: 'tools.hist.entityType',
      author: 'tools.hist.entityAuthor',
    };
    return t(keyMap[entityType]);
  }

  function historyActionName(action: ChangeLogItem['action']): string {
    const keyMap: Record<ChangeLogItem['action'], TranslationKey> = {
      create: 'tools.hist.actionCreate',
      update: 'tools.hist.actionUpdate',
      delete: 'tools.hist.actionDelete',
      restore: 'tools.hist.actionRestore',
    };
    return t(keyMap[action]);
  }

  function formatHistDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(i18n.locale, {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function handleRestore(item: ChangeLogItem) {
    await restoreChange(item.id);
    await loadHistory();
  }

  const toolsTabs = isTauri
    ? (['settings', 'database', 'history', 'import', 'export'] as const)
    : (['settings', 'database', 'history', 'export'] as const);
</script>

{#if !embedded}
  <button
    class="td-backdrop"
    onclick={() => (app.toolsOpen = false)}
    aria-label={t('tools.closeAria')}
  ></button>
{/if}

<div
  class={['td', { 'td-embedded': embedded }]}
  ontouchstart={tdTouchStart}
  ontouchend={tdTouchEnd}
  role={embedded ? 'region' : 'dialog'}
  aria-label={t('tools.title')}
  tabindex="-1"
>
  {#if !embedded}
    <nav class="td-tabs">
      <div class="td-tabs-scroll">
        {#each toolsTabs as tab}
          <button
            class={['td-tab', { on: app.toolsTab === tab }]}
            onclick={() => (app.toolsTab = tab)}
          >
            {t(`tools.tab.${tab}` as TranslationKey)}
          </button>
        {/each}
      </div>
      <button
        class="td-tab td-tab-close"
        onclick={() => (app.toolsOpen = false)}
        aria-label={t('app.close')}
        title={t('app.close')}
      >
        <Icon name="close" size={11} />
      </button>
    </nav>
  {/if}

  <div class="td-body-wrap">
    <div class="td-body">
      {#key app.toolsTab}
        <div class="td-pane">
          <!-- ── DATABASE / SOURCE ── -->
          {#if app.toolsTab === 'database'}
            {const usingApi = $derived(!isTauri || app.remoteApi)}
            {#if isTauri}
              <div class="settings-group">
                <div class="sg-title src-head">
                  {#if app.dbOpen && !usingApi}
                    <span class="db-led" aria-hidden="true"></span>
                  {/if}
                  {t('tools.db.localDb')}
                </div>
                {#if app.currentPlatform === 'android'}
                  {#if !app.dbOpen}
                    <p class="td-hint">{t('app.dbLoading')}</p>
                  {:else if usingApi}
                    <div class="td-acts">
                      <button
                        class="btn btn-au btn-sm btn-keycap"
                        onclick={() => void openLocalDb()}
                      >
                        <Icon name="database" size={15} />
                        {t('tools.db.openDb')}
                      </button>
                    </div>
                  {/if}
                {:else}
                  <div class="td-acts">
                    <button class="btn btn-au btn-sm btn-keycap" onclick={handleSwitch}>
                      <Icon name="database" size={15} />
                      {app.dbOpen && !usingApi ? t('tools.db.switchDb') : t('tools.db.openDb')}
                    </button>
                    <button class="btn btn-g btn-sm btn-keycap" onclick={handleNew}>
                      <Icon name="plus" size={15} />
                      {t('tools.db.newDb')}
                    </button>
                    {#if app.dbOpen && !usingApi}
                      <button class="btn btn-r btn-sm btn-keycap" onclick={closeDb}>
                        <Icon name="close" size={15} />
                        {t('tools.db.close')}
                      </button>
                    {/if}
                  </div>
                {/if}
                {#if app.dbOpen && !usingApi}
                  <div class="db-sub">
                    <div class="sg-title">
                      {t('tools.db.maintenance')}
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:.35rem">
                      <button
                        class="btn btn-sm btn-keycap"
                        onclick={async () => {
                          await rebuildFts();
                          triggerSummaryFlash();
                        }}
                      >
                        {t('tools.db.rebuildFts')}
                      </button>
                      <button
                        class="btn btn-sm btn-keycap"
                        onclick={async () => {
                          await compactDb();
                          triggerSummaryFlash();
                        }}
                      >
                        {t('tools.db.compactDb')}
                      </button>
                    </div>
                    <p class="td-hint" style="margin-top:.35rem">
                      {t('tools.db.maintenanceHint')}
                    </p>
                  </div>
                {/if}
              </div>
            {/if}

            <div class="settings-group">
              <div class="sg-title src-head">
                {#if app.dbOpen && usingApi}
                  <span class="db-led is-api" aria-hidden="true"></span>
                {/if}
                {t('tools.db.apiServer')}
              </div>
              <p class="td-hint" style="margin-bottom:.4rem">
                {t('tools.db.apiHint')}
              </p>
              <div style="display:flex;flex-direction:column;gap:.35rem">
                <div style="display:flex;flex-wrap:wrap;gap:.35rem">
                  <input
                    type="text"
                    class="conv-dir-input"
                    style="flex:1;min-width:180px"
                    placeholder="https://api.logli.rutma.top"
                    bind:value={customApiInput}
                  />
                  <button
                    class={[
                      'btn btn-sm btn-keycap',
                      { 'btn-g': app.dbOpen && usingApi, 'btn-au': !app.dbOpen || !usingApi },
                    ]}
                    onclick={saveCustomApi}
                  >
                    <Icon name={app.dbOpen && usingApi ? 'zap' : 'zap-off'} size={15} />
                    {app.dbOpen && usingApi ? t('tools.db.connectedApi') : t('tools.db.connectApi')}
                  </button>
                </div>
                <input
                  type="password"
                  class="conv-dir-input"
                  placeholder="API Token (Bearer, optional for read-only)"
                  bind:value={apiTokenInput}
                />
              </div>
              {#if usingApi && app.dbOpen}
                <RemoteUsersPanel />
              {/if}
              {#if isTauri && app.dbOpen && !usingApi}
                <div class="db-sub">
                  <div class="sg-title">{t('sync.title')}</div>
                  <div class="sync-row">
                    <button
                      type="button"
                      class="btn btn-au btn-sm btn-keycap"
                      disabled={syncState.syncing || syncState.resetRequired}
                      onclick={() => void runTwoWaySync()}
                    >
                      {syncState.syncing ? t('sync.syncing') : t('sync.btn')}
                    </button>
                    {#if remoteAheadCount() > 0 && !syncState.resetRequired}
                      <span class="sync-badge">
                        {t('sync.aheadBadge', { count: remoteAheadCount() })}
                      </span>
                    {/if}
                    <button
                      type="button"
                      class="btn btn-sm btn-keycap"
                      disabled={syncState.checking}
                      onclick={() => void checkSyncStatus()}
                    >
                      {t('sync.checkBtn')}
                    </button>
                  </div>
                  <label class="ck-row" style="margin-top:.4rem">
                    <input
                      type="checkbox"
                      class="ck"
                      checked={app.prefs.autoSyncOnOpen}
                      onchange={(e) =>
                        setPref('autoSyncOnOpen', (e.target as HTMLInputElement).checked)}
                    />
                    {t('sync.autoSyncOnOpen')}
                  </label>
                  {#if syncState.serverLatestId !== null}
                    <p class="td-hint" style="margin:.35rem 0 0">
                      {t('sync.statusCursor', {
                        local: syncState.lastSyncId,
                        remote: syncState.serverLatestId,
                      })}
                    </p>
                  {/if}
                  {#if syncState.resetRequired}
                    <div class="sync-reset-box" role="alert">
                      <div class="sync-reset-title">{t('sync.resetTitle')}</div>
                      <p class="td-hint" style="margin:.2rem 0 .45rem">
                        {syncState.pendingLocalCount > 0
                          ? t('sync.resetDirtyDesc', { count: syncState.pendingLocalCount })
                          : t('sync.resetCleanDesc')}
                      </p>
                      <div style="display:flex;flex-wrap:wrap;gap:.35rem">
                        <button
                          type="button"
                          class="btn btn-au btn-sm btn-keycap"
                          disabled={syncState.syncing}
                          onclick={() => void resetAndResync()}
                        >
                          {syncState.pendingLocalCount > 0
                            ? t('sync.saveAndResyncBtn')
                            : t('sync.resyncBtn')}
                        </button>
                        {#if syncState.pendingLocalCount > 0}
                          <button
                            type="button"
                            class="btn btn-sm btn-keycap"
                            onclick={() => (app.toolsTab = 'history')}
                          >
                            {t('sync.viewHistoryBtn')}
                          </button>
                        {/if}
                      </div>
                    </div>
                  {:else if syncState.lastError}
                    <p class="td-hint td-warn" style="margin:.25rem 0 0">{syncState.lastError}</p>
                  {/if}
                </div>
              {/if}
            </div>

            {#if app.dbOpen}
              <div>
                <div class="sg-title">
                  {t('tools.db.summary')}
                </div>
                <div
                  class={['db-stat-grid', { 'is-flashing': summaryFlash }]}
                  onanimationend={() => (summaryFlash = false)}
                >
                  <div class="ds-row">
                    <span class="dsl">{usingApi ? t('tools.db.server') : t('tools.db.file')}</span>
                    <span class="dsv dsv-file" title={app.dbPath}>
                      {usingApi ? app.dbPath : app.dbPath.split(/[/\\]/).pop()}
                    </span>
                  </div>
                  {#if dbInfo()}
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.created')}</span>
                      <span class="dsv">{dbInfo()?.created}</span>
                    </div>
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.version')}</span>
                      <span class="dsv">{dbInfo()?.version}</span>
                    </div>
                  {/if}
                  {#if app.dbStats}
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.words')}</span>
                      <span class="dsv">{app.dbStats.word_count.toLocaleString()}</span>
                    </div>
                    {const summaryLangs =
                      app.dbStats.definitions_by_language &&
                      Object.keys(app.dbStats.definitions_by_language).length > 0
                        ? Object.keys(app.dbStats.definitions_by_language)
                        : app.availableDefLangs}
                    {#if summaryLangs.length > 0}
                      <div class="ds-row">
                        <span class="dsl">{t('tools.db.languages')}</span>
                        <span class="dsv">
                          {summaryLangs.length} ({summaryLangs
                            .map((l) => l.toUpperCase())
                            .join(', ')})
                        </span>
                      </div>
                    {/if}
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.definitions')}</span>
                      <span class="dsv">{app.dbStats.definition_count.toLocaleString()}</span>
                    </div>
                    {#if app.dbStats.definitions_by_language}
                      {#each Object.entries(app.dbStats.definitions_by_language) as [lang, cnt]}
                        <div class="ds-row">
                          <span class="dsl dsl-sub">{lang.toUpperCase()}</span>
                          <span class="dsv dsv-sub">{cnt.toLocaleString()}</span>
                        </div>
                      {/each}
                    {/if}
                    {#if app.dbStats.key_count !== undefined && app.dbStats.key_count > 0}
                      <div class="ds-row">
                        <span class="dsl">{t('tools.db.keys')}</span>
                        <span class="dsv">{app.dbStats.key_count.toLocaleString()}</span>
                      </div>
                      {#if app.dbStats.keys_by_language}
                        {#each Object.entries(app.dbStats.keys_by_language) as [lang, cnt]}
                          <div class="ds-row">
                            <span class="dsl dsl-sub">{lang.toUpperCase()}</span>
                            <span class="dsv dsv-sub">{cnt.toLocaleString()}</span>
                          </div>
                        {/each}
                      {/if}
                    {/if}
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.events')}</span>
                      <span class="dsv">{app.dbStats.event_count}</span>
                    </div>
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.types')}</span>
                      <span class="dsv">{app.dbStats.type_count}</span>
                    </div>
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.authors')}</span>
                      <span class="dsv">{app.dbStats.author_count}</span>
                    </div>
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.affixes')}</span>
                      <span class="dsv">{app.dbStats.affix_count}</span>
                    </div>
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.spellings')}</span>
                      <span class="dsv">{app.dbStats.spelling_count}</span>
                    </div>
                    {#if app.dbStats.settings.length > 0}
                      <div class="ds-row">
                        <span class="dsl">{t('tools.db.settings')}</span>
                        <span class="dsv">
                          {t('tools.db.keysCount', {
                            count: app.dbStats.settings.length,
                            unit: tUnit('tools.db.key', app.dbStats.settings.length),
                          })}
                        </span>
                      </div>
                      {#each app.dbStats.settings.slice(0, 8) as s}
                        {#if s.key !== 'database_info'}
                          <div class="ds-row">
                            <span class="dsl dsl-sub">{s.key}</span>
                            <span class="dsv dsv-sub">{s.value}</span>
                          </div>
                        {/if}
                      {/each}
                    {/if}
                  {:else}
                    <div class="ds-row">
                      <span class="dsl">{t('tools.db.words')}</span>
                      <span class="dsv">{app.wordCount.toLocaleString()}</span>
                    </div>
                  {/if}
                </div>
              </div>
            {/if}

            <!-- ── IMPORT ── -->
          {:else if app.toolsTab === 'import'}
            {#if !app.dbOpen}
              <p class="td-hint td-warn">
                {t('tools.imp.openDbFirst')}
              </p>
            {/if}

            <div class="settings-group github-section">
              <div class="github-input-group">
                <input
                  type="url"
                  class="github-url-input"
                  placeholder="https://github.com/owner/repo/tree/branch/path"
                  value={impGithubUrl}
                  onchange={(e) => {
                    const target = e.target as HTMLInputElement;
                    if (target) impGithubUrl = target.value;
                  }}
                  disabled={impDownloading}
                />
                <button
                  class="btn btn-g btn-sm btn-keycap"
                  onclick={downloadFromGitHub}
                  disabled={impDownloading}
                >
                  <Icon name="git-branch" size={15} />
                  {impDownloading ? t('tools.imp.downloading') : t('tools.imp.fromGitHub')}
                </button>
              </div>
              <p class="github-help">{t('tools.imp.githubHelp')}</p>
            </div>

            {#if app.currentPlatform === 'android'}
              {#if impPaths.length === 0}
                <p class="td-hint">{t('tools.imp.androidHint')}</p>
              {/if}
            {:else}
              <div class="settings-group github-section">
                <div class="github-input-group">
                  <input
                    type="text"
                    class="github-url-input"
                    placeholder={t('tools.imp.filesPlaceholder')}
                    value={impPaths.some((p) => !p.startsWith('github://'))
                      ? impNames
                          .map((n) => (n.endsWith('.txt') || n.endsWith('.jsonl') ? n : `${n}.txt`))
                          .join(', ')
                      : ''}
                    readonly
                    onclick={pickImport}
                  />
                  <button class="btn btn-au btn-sm btn-keycap" onclick={pickImport}>
                    <Icon name="folder-search" size={15} />
                    {t('tools.imp.browseFiles')}
                  </button>
                </div>
                <p class="github-help">{t('tools.imp.filesHelp')}</p>
              </div>
            {/if}

            {#if impPaths.length > 0}
              <div class="settings-group">
                <div class="file-zone has">
                  {#each impPaths as p, idx}
                    <div class="file-row">
                      <span class="f-name">{bn(p)}</span>
                      <div class="fi-middle">
                        {#if impEditingIdx === idx}
                          <input
                            type="text"
                            class="fi-input"
                            value={impNames[idx]?.replace(/\.txt$/, '') || ''}
                            onchange={(e) => {
                              const target = e.target as HTMLInputElement;
                              if (target) {
                                updateName(idx, target.value);
                              }
                            }}
                            onblur={() => (impEditingIdx = null)}
                          />
                        {:else}
                          <button
                            class="fi-name-btn"
                            onclick={() => (impEditingIdx = idx)}
                            title={t('tools.imp.editFilenameTitle')}
                          >
                            {impNames[idx] || 'unnamed.txt'}
                          </button>
                        {/if}
                      </div>
                      <button class="btn btn-ic btn-sm btn-ghost btn-r" onclick={() => rmImp(p)}>
                        <Icon name="close" size={16} />
                      </button>
                    </div>
                  {/each}
                </div>
                <button
                  class="btn btn-g btn-keycap"
                  style="margin-top:.5rem;width:100%"
                  onclick={runImport}
                  disabled={impRunning || convRunning || !app.dbOpen}
                >
                  {impRunning || convRunning
                    ? t('tools.imp.importing')
                    : `${t('tools.imp.addToDb')} (${impPaths.length})`}
                </button>
              </div>
            {/if}

            {#if impResult}
              <div class={['imp-res', { err: impResult.errors > 0 }]}>
                <b>{impResult.errors ? '⚠' : '✓'}</b>
                {t('tools.imp.resultSummary', {
                  words: impResult.words,
                  defs: impResult.definitions,
                  events: impResult.events,
                  settings: impResult.settings,
                  errors: impResult.errors,
                })}
              </div>
            {/if}
            {#if convResult}
              <div class={['imp-res', { err: convResult.errors > 0 }]}>
                <b>{convResult.errors ? '⚠' : '✓'}</b>
                {t('tools.imp.convResultSummary', {
                  words: convResult.words,
                  defs: convResult.definitions,
                  events: convResult.events,
                  types: convResult.types,
                  authors: convResult.authors,
                  settings: convResult.settings,
                  errors: convResult.errors,
                })}
              </div>
            {/if}

            <!-- ── EXPORT ── -->
          {:else if app.toolsTab === 'export'}
            <div class="settings-group">
              <p class="td-hint" style="margin-bottom:.6rem">{t('tools.exp.hint')}</p>
              <!-- language pair selector -->
              <div class="fg" style="margin-bottom:.55rem">
                <p class="td-field-label" id="dir-label">{t('tools.exp.direction')}</p>
                <div class="pair-row" role="group" aria-labelledby="dir-label">
                  <CustomSelect
                    id="td-exp-from"
                    value={expFrom}
                    options={expPairOptions}
                    ariaLabel={t('tools.exp.fromLang')}
                    onChange={setExpFrom}
                  />
                  <button
                    type="button"
                    class="pair-swap btn-keycap"
                    title={t('tools.exp.swapPair')}
                    aria-label={t('tools.exp.swapPair')}
                    onclick={swapExpPair}
                  >
                    <Icon name="swap" size={16} />
                  </button>
                  <CustomSelect
                    id="td-exp-to"
                    value={expTo}
                    options={expPairOptions}
                    ariaLabel={t('tools.exp.toLang')}
                    onChange={setExpTo}
                  />
                </div>
              </div>
              <div class="fg" style="margin-bottom:.65rem">
                <label for="td-exp-event">
                  {t('tools.exp.filterByEvent')}
                  <span style="opacity:.5">{t('tools.exp.optional')}</span>
                </label>
                <CustomSelect
                  id="td-exp-event"
                  value={expEvent}
                  options={[
                    { value: '', label: t('tools.exp.allWords') },
                    ...app.events.map((ev) => ({ value: ev.name, label: ev.name })),
                  ]}
                  ariaLabel={t('tools.exp.filterByEvent')}
                  onChange={(v) => (expEvent = v)}
                />
              </div>
              <button
                class="btn btn-au btn-keycap"
                onclick={runExport}
                disabled={expRunning || !app.dbOpen}
              >
                {expRunning ? t('tools.exp.generating') : t('tools.exp.exportBtn')}
              </button>
              {#if !app.dbOpen}
                <p class="td-hint td-warn" style="margin-top:.4rem">{t('tools.imp.openDbFirst')}</p>
              {/if}
            </div>

            {#if isTauri && !isRemoteApiMode()}
              <div class="settings-group">
                <div class="sg-title">{t('tools.exp.sqliteTitle')}</div>
                <p class="td-hint" style="margin-bottom:.6rem">{t('tools.exp.sqliteHint')}</p>
                <p class="td-field-label" id="sql-langs-label">{t('tools.exp.sqliteLangs')}</p>
                {#if sqlLangs.length === 0}
                  <p class="td-hint" style="margin-bottom:.6rem">{t('tools.exp.sqliteNoLangs')}</p>
                {:else}
                  <div class="dir-row" role="group" aria-labelledby="sql-langs-label">
                    {#each sqlLangs as lang}
                      <button
                        type="button"
                        class={['dir-btn btn-keycap', { 'btn-active': sqlSelected.includes(lang) }]}
                        aria-pressed={sqlSelected.includes(lang)}
                        onclick={() => toggleSqlLang(lang)}
                      >
                        {lang.toUpperCase()}
                      </button>
                    {/each}
                  </div>
                {/if}
                <button
                  class="btn btn-keycap"
                  style="margin-top:.6rem"
                  onclick={runSqliteExport}
                  disabled={sqlRunning || !app.dbOpen || sqlSelected.length === 0}
                >
                  {sqlRunning ? t('tools.exp.generating') : t('tools.exp.sqliteBtn')}
                </button>
              </div>
            {/if}

            <!-- ── SETTINGS ── -->
          {:else if app.toolsTab === 'settings'}
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.languageTitle')}</div>
              <div class="dir-row" role="group" aria-label={t('tools.set.languageLabel')}>
                {#each LOCALES as loc}
                  <button
                    class={['dir-btn btn-keycap', { 'btn-active': i18n.locale === loc.code }]}
                    onclick={() => setLocale(loc.code)}
                  >
                    {loc.nativeName}
                  </button>
                {/each}
              </div>
            </div>

            <div class="settings-group">
              <div class="sg-title">{t('tools.set.themeTitle')}</div>
              <div class="dir-row" role="group" aria-label={t('tools.set.themeTitle')}>
                <button
                  type="button"
                  class={['dir-btn btn-keycap', { 'btn-active': app.themeMode === 'system' }]}
                  onclick={() => setThemeMode('system')}
                >
                  <Icon name="theme" size={14} />
                  {t('tools.set.themeSystem')}
                </button>
                <button
                  type="button"
                  class={['dir-btn btn-keycap', { 'btn-active': app.themeMode === 'light' }]}
                  onclick={() => setThemeMode('light')}
                >
                  <Icon name="sun" size={14} />
                  {t('tools.set.themeLight')}
                </button>
                <button
                  type="button"
                  class={['dir-btn btn-keycap', { 'btn-active': app.themeMode === 'dark' }]}
                  onclick={() => setThemeMode('dark')}
                >
                  <Icon name="moon" size={14} />
                  {t('tools.set.themeDark')}
                </button>
              </div>
            </div>

            <!-- Word list event filter -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.wordListFilter')}</div>
              <label class="sg-label" for="td-ev-filter">{t('tools.set.showActiveAt')}</label>
              <div class="ev-filter-wrap">
                <CustomSelect
                  id="td-ev-filter"
                  value={app.prefs.eventFilter !== null ? String(app.prefs.eventFilter) : ''}
                  options={[
                    { value: '', label: t('tools.set.allWordsOpt') },
                    ...app.events.map((ev) => ({ value: String(ev.id), label: ev.name })),
                  ]}
                  ariaLabel={t('tools.set.showActiveAt')}
                  onChange={(v) => selectEventFilter(v ? Number(v) : null)}
                />
              </div>
              <p class="td-hint" style="margin:.25rem 0 0">
                {t('tools.set.eventFilterHint')}
              </p>
            </div>

            <!-- Tooltips -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.defsDisplay')}</div>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.showTooltips}
                  onchange={(e) => setPref('showTooltips', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.showTooltips')}
              </label>
              <p class="td-hint" style="margin:.2rem 0">
                {#if app.currentPlatform === 'android'}
                  {t('tools.set.tooltipHintTap', { examples: '(2v), [G-J], lo —' })}
                {:else}
                  {t('tools.set.tooltipHintHover', { examples: '(2v), [G-J], lo —' })}
                {/if}
              </p>
              <div class="def-langs-setting">
                <div class="sg-sub">{t('tools.set.defLangs')}</div>
                <div class="def-lang-chips">
                  <button
                    type="button"
                    class={['def-lang-chip', { on: app.prefs.defLangs.length === 0 }]}
                    aria-pressed={app.prefs.defLangs.length === 0}
                    onclick={clearDefLangs}
                  >
                    {t('tools.set.defLangsAll')}
                  </button>
                  {#each app.availableDefLangs.length > 0 ? app.availableDefLangs : ['en', 'ru'] as code}
                    <button
                      type="button"
                      class={['def-lang-chip', { on: app.prefs.defLangs.includes(code) }]}
                      aria-pressed={app.prefs.defLangs.includes(code)}
                      onclick={() => toggleDefLang(code)}
                    >
                      {code.toUpperCase()}
                    </button>
                  {/each}
                </div>
                <p class="td-hint" style="margin:.25rem 0 0">{t('tools.set.defLangsHint')}</p>
              </div>
            </div>

            <div class="settings-group">
              <div class="sg-title">{t('tools.set.sidebarList')}</div>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.showTypeTag}
                  onchange={(e) => setPref('showTypeTag', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.showTypeTag')}
              </label>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.showDefCount}
                  onchange={(e) => setPref('showDefCount', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.showDefCount')}
              </label>
            </div>

            <!-- Meta field visibility -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.visibleMeta')}</div>
              <div class="ck-grid">
                {#each META_OPTS as opt}
                  <label class="ck-row">
                    <input
                      type="checkbox"
                      class="ck"
                      checked={app.prefs.visibleMeta.includes(opt.key)}
                      onchange={() => toggleMetaField(opt.key)}
                    />
                    {t(opt.labelKey)}
                  </label>
                {/each}
              </div>
              {#if app.prefs.visibleMeta.length === 0}
                <p class="td-hint td-warn" style="margin-top:.3rem">
                  {t('tools.set.noMetaSelected')}
                </p>
              {/if}
            </div>

            <!-- Default expanded sections in word detail -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.expandedSections')}</div>
              <div class="ck-grid">
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    checked={app.prefs.defOpenDefs}
                    onchange={(e) => setPref('defOpenDefs', (e.target as HTMLInputElement).checked)}
                  />
                  {t('word.definitions')}
                </label>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    checked={app.prefs.defOpenUsedIn}
                    onchange={(e) =>
                      setPref('defOpenUsedIn', (e.target as HTMLInputElement).checked)}
                  />
                  {t('word.usedIn')}
                </label>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    checked={app.prefs.defOpenParents}
                    onchange={(e) =>
                      setPref('defOpenParents', (e.target as HTMLInputElement).checked)}
                  />
                  {t('word.parents')}
                </label>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    checked={app.prefs.defOpenChildren}
                    onchange={(e) =>
                      setPref('defOpenChildren', (e.target as HTMLInputElement).checked)}
                  />
                  {t('word.children')}
                </label>
              </div>
            </div>

            <!-- Behavior -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.behaviorTitle')}</div>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.autoSearchLang}
                  onchange={(e) =>
                    setPref('autoSearchLang', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.autoSearchLang')}
              </label>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.autoCollapseList}
                  onchange={(e) =>
                    setPref('autoCollapseList', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.autoCollapseList')}
              </label>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.autoOpenOnScroll}
                  onchange={(e) =>
                    setPref('autoOpenOnScroll', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.autoOpenOnScroll')}
              </label>
            </div>

            <!-- E→L search results display -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.elResults')}</div>
              <label class="ck-row">
                <input
                  type="checkbox"
                  class="ck"
                  checked={app.prefs.elShowDetails}
                  onchange={(e) => setPref('elShowDetails', (e.target as HTMLInputElement).checked)}
                />
                {t('tools.set.showDetails')}
              </label>
              <div class={['ck-indent', { 'ck-disabled': !app.prefs.elShowDetails }]}>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    disabled={!app.prefs.elShowDetails}
                    checked={app.prefs.elShowSnippet}
                    onchange={(e) =>
                      setPref('elShowSnippet', (e.target as HTMLInputElement).checked)}
                  />
                  {t('tools.set.elSnippet')}
                </label>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    disabled={!app.prefs.elShowDetails}
                    checked={app.prefs.elShowGrammar}
                    onchange={(e) =>
                      setPref('elShowGrammar', (e.target as HTMLInputElement).checked)}
                  />
                  {t('tools.set.elGrammar')}
                </label>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    disabled={!app.prefs.elShowDetails}
                    checked={app.prefs.elShowType}
                    onchange={(e) => setPref('elShowType', (e.target as HTMLInputElement).checked)}
                  />
                  {t('tools.set.elType')}
                </label>
                <label class="ck-row">
                  <input
                    type="checkbox"
                    class="ck"
                    disabled={!app.prefs.elShowDetails}
                    checked={app.prefs.elShowCount}
                    onchange={(e) => setPref('elShowCount', (e.target as HTMLInputElement).checked)}
                  />
                  {t('tools.set.elCount')}
                </label>
              </div>
            </div>

            <div class="settings-group version-group">
              <span class="sg-title version-label">LOD Manager v{appVersion}</span>
              <div class="version-acts">
                {#if isTauri && app.currentPlatform !== 'android' && app.currentPlatform !== 'ios'}
                  {#if app.updateAvailable}
                    <button
                      class="btn btn-g btn-sm btn-keycap"
                      onclick={() => installUpdate()}
                      title={t('tools.set.installUpdateTitle')}
                    >
                      {t('tools.set.installUpdate', { version: app.updateVersion })}
                    </button>
                  {/if}
                  <button
                    class="btn btn-ic btn-keycap"
                    onclick={() => checkForUpdate()}
                    title={t('tools.set.checkUpdatesTitle')}
                  >
                    <Icon name="update" size={18} />
                  </button>
                {/if}
                <button
                  class={['btn btn-ic btn-keycap', { 'btn-active': app.debugVisible }]}
                  aria-pressed={app.debugVisible}
                  onclick={() => (app.debugVisible = !app.debugVisible)}
                  title={app.debugVisible ? t('tools.set.hideDebug') : t('tools.set.showDebug')}
                >
                  <Icon name="bug" size={18} />
                </button>
              </div>
            </div>

            <!-- ── HISTORY / TRASH ── -->
          {:else if app.toolsTab === 'history'}
            <div class="settings-group hist-card">
              <div class="sg-title">{t('tools.set.editorTitle')}</div>
              <label class="sg-label" for="td-editor-name">{t('tools.set.editorLabel')}</label>
              <input
                id="td-editor-name"
                type="text"
                class="conv-dir-input"
                style="width:100%;margin-top:.25rem"
                placeholder={t('tools.set.editorPh')}
                value={app.prefs.editorName}
                oninput={(e) => setPref('editorName', (e.target as HTMLInputElement).value)}
              />
              <p class="td-hint" style="margin:.3rem 0 0">{t('tools.set.editorHint')}</p>
            </div>

            <div class="settings-group hist-card">
              <div class="hist-head">
                <div class="sg-title" style="margin:0">{t('tools.hist.title')}</div>
                {#if app.dbOpen && (!app.remoteApi || app.isAdmin)}
                  <button
                    type="button"
                    class="btn btn-sm btn-keycap"
                    disabled={histLoading}
                    onclick={() => void loadHistory()}
                  >
                    {t('tools.hist.refresh')}
                  </button>
                {/if}
              </div>

              {#if (!isTauri || app.remoteApi) && !app.isAdmin}
                <p class="td-hint" style="margin:.4rem 0 0">{t('tools.hist.localOnly')}</p>
              {:else if !app.dbOpen}
                <p class="td-hint td-warn" style="margin:.4rem 0 0">{t('tools.imp.openDbFirst')}</p>
              {:else}
                <div class="hist-filters">
                  <button
                    type="button"
                    class={['def-lang-chip', { on: histFilter === 'all' }]}
                    onclick={() => (histFilter = 'all')}
                  >
                    {t('tools.hist.filterAll')} ({histItems.length})
                  </button>
                  <button
                    type="button"
                    class={['def-lang-chip', { on: histFilter === 'trash' }]}
                    onclick={() => (histFilter = 'trash')}
                  >
                    {t('tools.hist.filterTrash')} ({histItems.filter(
                      (i) => i.action === 'delete' && i.reverted_by === null
                    ).length})
                  </button>
                  <button
                    type="button"
                    class={['def-lang-chip', { on: histFilter === 'update' }]}
                    onclick={() => (histFilter = 'update')}
                  >
                    {t('tools.hist.filterUpdates')}
                  </button>
                  <button
                    type="button"
                    class={['def-lang-chip', { on: histFilter === 'create' }]}
                    onclick={() => (histFilter = 'create')}
                  >
                    {t('tools.hist.filterCreates')}
                  </button>
                </div>

                {#if histLoading && histItems.length === 0}
                  <p class="td-hint" style="margin:.5rem 0 0">{t('tools.hist.loading')}</p>
                {:else if filteredHistory.length === 0}
                  <p class="td-hint" style="margin:.5rem 0 0">
                    {histFilter === 'trash' ? t('tools.hist.emptyTrash') : t('tools.hist.empty')}
                  </p>
                {:else}
                  <div class="hist-list">
                    {#each filteredHistory as item (item.id)}
                      <div class={['hist-row', { 'is-reverted': item.reverted_by !== null }]}>
                        <div class="hist-main">
                          <div class="hist-top">
                            <span
                              class={[
                                'hist-badge',
                                {
                                  'is-del': item.action === 'delete',
                                  'is-upd': item.action === 'update',
                                  'is-add': item.action === 'create',
                                  'is-res': item.action === 'restore',
                                },
                              ]}
                            >
                              {historyActionName(item.action)}
                            </span>
                            <span class="hist-entity">{historyEntityName(item.entity_type)}</span>
                            <span class="hist-label" title={historyLabel(item)}>
                              {historyLabel(item)}
                            </span>
                          </div>
                          <div class="hist-meta">
                            <span>{item.actor}</span>
                            <span>·</span>
                            <span>{formatHistDate(item.created_at)}</span>
                          </div>
                        </div>
                        <div class="hist-act">
                          {#if item.reverted_by !== null}
                            <span class="hist-reverted">{t('tools.hist.reverted')}</span>
                          {:else if (item.action === 'delete' || item.action === 'update') && !app.readonly && app.isAdmin}
                            <button
                              type="button"
                              class="btn btn-sm btn-au btn-keycap"
                              onclick={() => void handleRestore(item)}
                            >
                              {t('tools.hist.restore')}
                            </button>
                          {/if}
                        </div>
                      </div>
                    {/each}
                  </div>
                {/if}
              {/if}
            </div>
          {/if}
        </div>
      {/key}
    </div>
  </div>
</div>

<style>
  .ev-filter-wrap {
    margin-top: 0.25rem;
  }
  .sg-label {
    font-size: var(--fs-xs);
    color: var(--text2);
    display: block;
  }
  .def-langs-setting {
    margin-top: 0.6rem;
    padding-top: 0.55rem;
    border-top: 1px solid var(--border);
  }
  .sg-sub {
    font-size: var(--fs-xs);
    color: var(--text2);
    margin-bottom: 0.35rem;
  }
  .def-lang-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .def-lang-chip {
    padding: 0.2rem 0.55rem;
    border-radius: var(--r-sm);
    font-family: inherit;
    font-size: var(--fs-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    color: var(--text2);
    background: var(--surf2);
    border: 1px solid var(--border);
    cursor: pointer;
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast);
  }
  .def-lang-chip:hover {
    color: var(--text);
    border-color: var(--border2);
  }
  .def-lang-chip.on {
    color: var(--gold);
    background: var(--gold-g);
    border-color: var(--gold-d);
  }
  .def-lang-chip:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  .td-backdrop {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
    border: none;
    padding: 0;
    outline: none;
    cursor: default;
    z-index: var(--z-modal);
  }
  .td {
    position: fixed;
    right: 0;
    top: 0;
    bottom: var(--sp-2);
    width: 440px;
    max-width: 94vw;
    background: transparent;
    border: none;
    z-index: calc(var(--z-modal) + 1);
    display: flex;
    flex-direction: column;
    animation: td-in 180ms cubic-bezier(0.2, 0, 0, 1);
    overflow: visible;
  }
  .td.td-embedded {
    position: relative;
    inset: auto;
    width: 100%;
    max-width: none;
    height: 100%;
    z-index: auto;
    animation: none;
  }
  .td.td-embedded .td-body-wrap {
    border: none;
    border-radius: 0;
    box-shadow: none;
    background: transparent;
    overflow: visible;
  }
  .td.td-embedded .td-body-wrap::before {
    display: none;
  }
  .td.td-embedded .td-body {
    max-width: none;
    padding: 0 0.75rem 0 0;
    margin-right: -0.75rem;
    background: transparent;
    container-type: inline-size;
  }
  @container (min-width: 780px) {
    .td.td-embedded .td-pane {
      display: block;
      columns: 2;
      column-gap: 1.25rem;
    }
    .td.td-embedded .td-pane > * {
      break-inside: avoid;
      margin-bottom: 1rem;
    }
    .td.td-embedded .td-pane > .td-hint {
      column-span: all;
    }
  }
  @keyframes td-in {
    from {
      transform: translateX(100%);
    }
    to {
      transform: translateX(0);
    }
  }
  @media (max-width: 640px) {
    .td {
      right: 0;
      left: 0;
      top: auto;
      bottom: 0;
      width: 100%;
      max-width: 100%;
      background: transparent;
      border-left: none;
      border-top: none;
      border-radius: 0;
      box-shadow: none;
      height: 85vh;
      height: 85dvh;
      max-height: calc(100vh - env(safe-area-inset-top, 0px) - 32px);
      max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 32px);
      min-height: 50vh;
      min-height: 50dvh;
      overflow: hidden;
      animation: td-up 200ms ease;
    }
    @keyframes td-up {
      from {
        transform: translateY(100%);
      }
      to {
        transform: translateY(0);
      }
    }
  }
  .td-tabs {
    position: relative;
    z-index: 2;
    margin-bottom: -1px;
    overflow: hidden;
    display: flex;
    align-items: flex-end;
    gap: 0;
    padding: 8px 0 0 14px;
    background: transparent;
    flex-shrink: 0;
  }
  .td-tabs-scroll {
    display: flex;
    align-items: flex-end;
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    padding-top: 2px;
    padding-right: 12px;
  }
  .td-tabs-scroll::-webkit-scrollbar {
    display: none;
  }
  .td-tabs::after {
    display: none;
  }
  .td-tab {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: var(--tab-h);
    padding: 6px var(--tab-pad-x) 0;
    margin-bottom: 0;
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
    transition:
      color 260ms ease,
      transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .td-tab + .td-tab {
    margin-left: -10px;
  }
  .td-tab::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: var(--surf2);
    border: 1.5px solid var(--border2);
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    transform: perspective(36px) rotateX(14deg);
    transform-origin: bottom;
    transition:
      background 280ms ease,
      border-color 280ms ease,
      box-shadow 420ms cubic-bezier(0.04, 0.92, 0.12, 1);
  }
  .td-tab:active:not(.on) {
    color: var(--gold);
    transform: translateY(3.5px);
    transition-duration: 50ms;
  }
  .td-tab:active:not(.on)::before {
    border-color: var(--gold-d);
    transition-duration: 50ms;
  }
  .td-tab:hover:not(.on) {
    z-index: 2;
    color: var(--text);
  }
  .td-tab:hover:not(.on)::before {
    background: var(--surf3);
    border-color: var(--border3);
  }
  .td-tab.on {
    z-index: calc(var(--z-base) + 4);
    height: var(--tab-h-active);
    padding-top: 9px;
    margin-bottom: 0;
    transform: translateY(0);
    color: var(--gold);
  }
  .td-tab.on::before {
    background: var(--surf);
    background-clip: padding-box;
    border-color: var(--border3);
    border-top-color: transparent;
    border-bottom: none;
  }
  .td-tab.on::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    border: 1px solid var(--gold);
    border-top-width: 3px;
    border-bottom: none;
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    transform: perspective(36px) rotateX(14deg);
    transform-origin: bottom;
    clip-path: inset(0 0 calc(100% - 5.5px) 0 round 0 0 1.5px 1.5px);
  }
  .td-tab.td-tab-close {
    flex: 0 0 82px;
    margin-left: -10px;
    margin-right: -46px;
    padding: 4px 46px 0 4px;
    background: transparent;
    color: var(--red);
    z-index: calc(var(--z-base) + 5);
  }
  .td-tab.td-tab-close::before {
    background: var(--surf);
    background-clip: padding-box;
    border-bottom: none;
  }
  .td-tab.td-tab-close:hover {
    background: transparent;
    color: var(--red);
  }
  .td-tab.td-tab-close:hover::before {
    background: var(--surf);
    border-color: var(--border2);
    border-top-color: transparent;
    border-bottom: none;
  }
  .td-tab.td-tab-close:hover::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    border: 1px solid var(--red);
    border-top-width: 3px;
    border-bottom: none;
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    transform: perspective(36px) rotateX(14deg);
    transform-origin: bottom;
    clip-path: inset(0 0 calc(100% - 5.5px) 0 round 0 0 1.5px 1.5px);
  }
  @media (max-width: 640px) {
    .td-tabs {
      background: transparent;
      padding: 6px 0 0 8px;
    }
    .td-tabs-scroll .td-tab {
      padding-left: 10px;
      padding-right: 10px;
      font-size: var(--fs-label);
      letter-spacing: 0.03em;
    }
    .td-tab.td-tab-close {
      padding: 4px 46px 0 4px;
    }
  }
  .td-body-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--surf);
    background-clip: padding-box;
    border: 1px solid var(--border2);
    border-right: none;
    border-radius: var(--r-md) 0 0 var(--r-lg);
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, var(--border3) 22%, transparent),
      -8px 4px 28px var(--shd-lg);
    overflow: hidden;
  }
  .td-body-wrap::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 12px;
    background: linear-gradient(to bottom, var(--surf), transparent);
    pointer-events: none;
    z-index: 5;
  }
  .td-body {
    flex: 1;
    min-height: 0;
    background: var(--surf);
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior-y: contain;
    padding: 1rem 0.85rem calc(1.5rem + env(safe-area-inset-bottom, 0px));
  }
  .td-pane {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    animation: td-fade 150ms ease;
  }
  @keyframes td-fade {
    from {
      opacity: 0;
      transform: translateY(2px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  .td-field-label {
    font-size: var(--fs-label);
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    margin-bottom: 0.22rem;
    display: block;
  }
  .td-hint {
    font-size: var(--fs-xs);
    color: var(--text3);
    line-height: 1.5;
  }
  .td-warn {
    color: var(--red);
    margin-top: 0.3rem;
  }
  .td-acts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .src-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }
  .db-sub {
    margin-top: 0.75rem;
  }
  .db-led.is-api {
    background: var(--teal);
    box-shadow: 0 0 6px var(--teal);
  }
  /* issue #2: stats grid */
  .db-stat-grid {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.24rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: 0;
    padding: 0.7rem 0.85rem;
    margin-bottom: 0.45rem;
    font-variant-numeric: tabular-nums;
  }
  .db-stat-grid.is-flashing {
    animation: db-summary-flash 900ms cubic-bezier(0.04, 0.92, 0.12, 1);
  }
  @keyframes db-summary-flash {
    0% {
      border-color: var(--gold);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--gold) 28%, transparent);
    }
    100% {
      border-color: var(--border);
      box-shadow: none;
    }
  }
  .db-stat-grid::before {
    content: '';
    position: absolute;
    inset: -1px;
    pointer-events: none;
    background:
      linear-gradient(var(--gold), var(--gold)) 0 0 / 9px 1px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 0 0 / 1px 9px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 100% 0 / 9px 1px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 100% 0 / 1px 9px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 0 100% / 9px 1px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 0 100% / 1px 9px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 100% 100% / 9px 1px no-repeat,
      linear-gradient(var(--gold), var(--gold)) 100% 100% / 1px 9px no-repeat;
  }
  .ds-row {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    min-width: 0;
  }
  .ds-row::after {
    content: '';
    flex: 1;
    min-width: 16px;
    order: 1;
    border-bottom: 1px dotted var(--border2);
    transform: translateY(-2px);
  }
  .dsl {
    font-size: var(--fs-label);
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.07em;
    flex-shrink: 0;
  }
  .dsv {
    order: 2;
    font-size: var(--fs-sm);
    color: var(--text);
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: right;
  }
  .dsv-file {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .db-led {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--green);
    box-shadow:
      0 0 6px var(--green-g),
      0 0 3px var(--green);
    animation: db-led-pulse 2.4s ease-in-out infinite;
  }
  @keyframes db-led-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.45;
    }
  }
  .dsl-sub {
    font-size: var(--fs-label);
    padding-left: 0.5rem;
    color: var(--text3);
  }
  .dsv-sub {
    font-size: var(--fs-xs);
    color: var(--text2);
  }

  /* export language pair */
  .pair-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: var(--gap-sm);
  }
  .pair-swap {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    font-size: var(--fs-sm);
    color: var(--text2);
    cursor: pointer;
    flex-shrink: 0;
  }
  /* export direction */
  .dir-row {
    display: flex;
    gap: 0.35rem;
    margin-top: 0.2rem;
  }
  .dir-btn {
    flex: 1;
    height: 28px;
    font-size: var(--fs-xs);
    font-family: inherit;
    cursor: pointer;
  }

  /* import */
  .file-zone {
    border: 1px dashed var(--border2);
    border-radius: var(--r-lg);
    padding: 0.4rem 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-height: 40px;
    justify-content: center;
    align-items: flex-start;
  }
  .file-zone.has {
    align-items: stretch;
    justify-content: flex-start;
  }
  .file-row {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    padding: 0.12rem 0.3rem;
    min-height: 26px;
  }
  .f-name {
    font-size: var(--fs-xs);
    color: var(--gold);
    font-weight: 600;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 120px;
  }
  .imp-res {
    font-size: var(--fs-base);
    padding: 0.5rem 0.65rem;
    border-radius: var(--r-md);
    background: var(--green-g);
    border: 1px solid var(--green-d);
    color: var(--green);
    line-height: 1.5;
  }
  .imp-res.err {
    background: var(--red-g);
    border-color: var(--red-d);
    color: var(--red);
  }

  .sync-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .sync-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.12rem 0.42rem;
    font-size: var(--fs-xs);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--gold);
    background: var(--gold-g);
    border: 1px solid var(--gold-d);
    border-radius: var(--r-sm);
  }
  .sync-reset-box {
    margin-top: 0.45rem;
    padding: 0.55rem 0.65rem;
    border: 1px solid var(--gold-d);
    border-radius: var(--r-md);
    background: var(--gold-g);
  }
  .sync-reset-title {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--gold);
  }
  /* text converter */
  .conv-dir-input {
    flex: 1;
    padding: 0.3rem 0.5rem;
    font-size: var(--fs-sm);
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    border-radius: var(--r-md);
    color: var(--text);
    font-family: inherit;
    transition:
      border-color var(--tr-fast),
      box-shadow var(--tr-fast);
  }
  .conv-dir-input:focus {
    outline: none;
    border-color: var(--gold);
    box-shadow: 0 0 0 2px var(--gold-g);
  }
  .conv-dir-input:read-only {
    cursor: default;
    opacity: 0.8;
  }

  /* settings */
  .ck-indent {
    margin-left: 1.3rem;
    display: flex;
    flex-direction: column;
    gap: 0.05rem;
  }
  .ck-disabled {
    opacity: 0.4;
    pointer-events: none;
  }
  .settings-group {
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.6rem 0.75rem;
  }
  .sg-title {
    font-size: var(--fs-label);
    font-weight: 700;
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 0.42rem;
  }
  .ck-grid {
    display: flex;
    flex-direction: column;
  }
  @media (min-width: 641px) {
    .ck-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 1rem;
    }
  }
  .ck-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--fs-sm);
    color: var(--text2);
    padding: 0.22rem 0;
    cursor: pointer;
    user-select: none;
  }
  .ck-row:hover {
    color: var(--text);
  }
  .ck {
    accent-color: var(--gold);
    width: 13px;
    height: 13px;
    flex-shrink: 0;
    cursor: pointer;
  }

  .ck:not(:checked) {
    filter: sepia(1) hue-rotate(30deg) brightness(0.5) saturate(0.8);
  }

  :global([data-theme='light']) .ck:not(:checked) {
    filter: sepia(1) hue-rotate(30deg) brightness(0.7) saturate(1.2);
  }

  /* GitHub section */
  .github-section {
    margin-bottom: 0;
  }

  .github-input-group {
    display: flex;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
    flex-wrap: nowrap;
    align-items: center;
  }

  .github-url-input {
    flex: 1;
    min-width: 0;
    padding: 0.28rem 0.5rem;
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-lg);
    color: var(--text);
    font-size: var(--fs-sm);
    font-family: inherit;
  }

  .github-input-group .btn {
    flex-shrink: 0;
    white-space: nowrap;
    min-width: 6.2rem;
    justify-content: center;
  }

  .github-url-input:focus {
    outline: none;
    border-color: var(--gold);
    box-shadow: 0 0 0 2px var(--gold-g);
  }

  .github-url-input:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .github-help {
    font-size: var(--fs-xs);
    color: var(--text3);
    margin: 0;
  }

  /* File naming edit */
  .fi-middle {
    flex: 1;
    min-width: 0;
  }

  .fi-input {
    width: 100%;
    padding: 0.2rem 0.4rem;
    border: 1px solid var(--gold);
    background: var(--surf);
    color: var(--text);
    border-radius: var(--r-sm);
    font-size: var(--fs-xs);
    font-family: inherit;
  }

  .fi-input:focus {
    outline: none;
    box-shadow: 0 0 0 2px var(--gold-g);
  }

  .fi-name-btn {
    background: none;
    border: none;
    color: var(--text2);
    font-size: var(--fs-xs);
    cursor: pointer;
    padding: 0;
    text-align: left;
    font-family: inherit;
  }

  .fi-name-btn:hover {
    color: var(--text);
    text-decoration: underline;
  }

  .version-group {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
  }
  .version-acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    margin-top: 0.2rem;
  }
  .version-label {
    text-align: center;
    display: block;
    width: 100%;
  }

  /* ── History & Trash ── */
  .hist-card {
    column-span: all;
  }
  .hist-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.55rem;
  }
  .hist-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-bottom: 0.65rem;
  }
  .hist-list {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .hist-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    padding: 0.45rem 0.6rem;
    background: var(--surf);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .hist-row.is-reverted {
    opacity: 0.6;
  }
  .hist-main {
    min-width: 0;
    flex: 1;
  }
  .hist-top {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.35rem;
    min-width: 0;
  }
  .hist-badge {
    font-size: var(--fs-label);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 0.1rem 0.38rem;
    border-radius: var(--r-sm);
    border: 1px solid var(--border2);
    color: var(--text2);
    background: var(--surf2);
  }
  .hist-badge.is-del {
    color: var(--red);
    border-color: var(--red-d);
    background: var(--red-g);
  }
  .hist-badge.is-add,
  .hist-badge.is-res {
    color: var(--green);
    border-color: var(--green-d);
    background: var(--green-g);
  }
  .hist-badge.is-upd {
    color: var(--gold);
    border-color: var(--gold-d);
    background: var(--gold-g);
  }
  .hist-entity {
    font-size: var(--fs-xs);
    color: var(--text3);
  }
  .hist-label {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }
  .hist-meta {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: var(--fs-xs);
    color: var(--text3);
    margin-top: 0.18rem;
  }
  .hist-act {
    flex-shrink: 0;
  }
  .hist-reverted {
    font-size: var(--fs-xs);
    color: var(--text3);
    font-style: italic;
  }
</style>
