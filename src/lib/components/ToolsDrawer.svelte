<script lang="ts">
  import { openFilePicker, saveFileDialog, getAppVersion } from '../tauriBridge';
  import { isRemoteApiMode, isTauri, setRemoteApiMode } from '../api';
  import { getApiBase, getApiToken, setApiToken, setCustomApiBase } from '../api/httpAdapter';
  import Icon from './Icon.svelte';
  import {
    app,
    openDb,
    createDb,
    closeDb,
    importFiles,
    convertTextFiles,
    exportHtmlToFile,
    toast,
    loadDbStats,
    setPref,
    toggleMetaField,
    rebuildFts,
    compactDb,
    loadWords,
    checkForUpdate,
    installUpdate,
  } from '../store.svelte';
  import { i18n, LOCALES, setLocale, t, tUnit } from '../i18n/index.svelte';
  import type { TranslationKey } from '../i18n/index.svelte';
  import type { ImportResult } from '../../types';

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
  async function saveCustomApi() {
    setCustomApiBase(customApiInput);
    setApiToken(apiTokenInput);
    if (isTauri) {
      setRemoteApiMode(Boolean(customApiInput.trim()));
    }
    toast(t('toast.apiUpdated'), 'ok');
    await openDb('');
  }
  function switchToLocalDb() {
    setRemoteApiMode(false);
    closeDb();
  }

  async function pickImport() {
    const sel = await openFilePicker({
      multiple: true,
      title: t('tools.imp.pickTitle'),
      filters: [{ name: 'Text', extensions: ['txt'] }],
    });
    if (sel) {
      impPaths = Array.isArray(sel) ? sel : [sel];
      impNames = impPaths.map((p) => bn(p).replace(/\.txt$/, ''));
      impResult = null;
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
          file.type === 'file' && file.name.endsWith('.txt')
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
    if (!impNames[idx].endsWith('.txt')) {
      impNames[idx] = `${impNames[idx]}.txt`;
    }
  }
  async function runImport() {
    if (!impPaths.length || impRunning) return;
    impRunning = true;
    impResult = null;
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

  // ── Text Converter Functions ────────────────────────────────────────────
  async function pickConverterDir() {
    const sel = await openFilePicker({
      title: t('tools.imp.convPickTitle'),
      multiple: false,
      directory: true,
    });
    if (sel) {
      convDir = (Array.isArray(sel) ? sel[0] : sel) ?? '';
      convResult = null;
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
  // Direction: 'le' = Loglan→English (standard), 'el' = English→Loglan (reversed)
  // For now both use same HTML structure; direction saved for future use
  let expEvent = $state('');
  let expDir = $state<'le' | 'el'>('le');
  let expRunning = $state(false);

  function buildExportName(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
    const dir = expDir === 'el' ? 'E_to_L' : 'L_to_E';
    const ev = expEvent ? `_${expEvent.replace(/\s+/g, '_')}` : '';
    return `LOD_${dir}${ev}_${date}_${time}.html`;
  }

  async function runExport() {
    if (expRunning || !app.dbOpen) return;
    const dest = await saveFileDialog({
      title: t('tools.exp.saveTitle'),
      defaultPath: buildExportName(),
      filters: [{ name: 'HTML', extensions: ['html'] }],
    });
    if (!dest) return;
    expRunning = true;
    try {
      await exportHtmlToFile(dest, expEvent || null);
      toast(t('tools.exp.exportedToast', { file: bn(dest) }), 'ok');
      app.toolsOpen = false;
    } catch (e) {
      toast(String(e), 'err');
    } finally {
      expRunning = false;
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
  ];
  // ── Settings event filter dropdown ────────────────────────────────────────
  let evMenuOpen = $state(false);
  let evTriggerEl = $state<HTMLButtonElement | undefined>(undefined);
  let evMenuRect = $state({ top: 0, left: 0, width: 260 });
  const evFilterLabel = $derived(
    app.prefs.eventFilter
      ? (app.events.find((e) => e.id === app.prefs.eventFilter)?.name ?? t('tools.set.allWordsOpt'))
      : t('tools.set.allWordsOpt')
  );
  function toggleEvMenu() {
    if (!evMenuOpen && evTriggerEl) {
      const r = evTriggerEl.getBoundingClientRect();
      evMenuRect = {
        top: Math.round(r.bottom + 4),
        left: Math.round(r.left),
        width: Math.round(r.width),
      };
    }
    evMenuOpen = !evMenuOpen;
  }
  async function selectEventFilter(val: number | null) {
    evMenuOpen = false;
    setPref('eventFilter', val);
    await loadWords();
  }
  $effect(() => {
    if (!evMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        evMenuOpen = false;
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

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
  const toolsTabs = isTauri
    ? (['settings', 'database', 'import', 'export'] as const)
    : (['settings', 'database'] as const);
</script>

<button
  class="td-backdrop"
  onclick={() => (app.toolsOpen = false)}
  aria-label={t('tools.closeAria')}
></button>

<div
  class="td"
  ontouchstart={tdTouchStart}
  ontouchend={tdTouchEnd}
  role="dialog"
  aria-label={t('tools.title')}
  tabindex="-1"
>
  <nav class="td-tabs">
    {#each toolsTabs as tab}
      <button class="td-tab" class:on={app.toolsTab === tab} onclick={() => (app.toolsTab = tab)}>
        {t(`tools.tab.${tab}` as TranslationKey)}
      </button>
    {/each}
    <button
      class="td-tab td-tab-close"
      onclick={() => (app.toolsOpen = false)}
      aria-label={t('app.close')}
      title={t('app.close')}
    >
      <Icon name="close" size={11} />
    </button>
  </nav>

  <div class="td-body-wrap">
    <div class="td-body">
      {#key app.toolsTab}
        <div class="td-pane">
          <!-- ── DATABASE ── -->
          {#if app.toolsTab === 'database'}
            {#if app.dbOpen}
              <div class="db-stat-grid">
                <div class="ds-row">
                  <span class="dsl">{t('tools.db.file')}</span>
                  <span class="dsv dsv-file" title={app.dbPath}>
                    <span class="db-led" aria-hidden="true"></span>
                    {app.dbPath.split(/[/\\]/).pop()}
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
                  <div class="ds-row">
                    <span class="dsl">{t('tools.db.definitions')}</span>
                    <span class="dsv">{app.dbStats.definition_count.toLocaleString()}</span>
                  </div>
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
              {#if isTauri}
                <!-- issue #1: no ellipsis on buttons -->
                {#if app.currentPlatform !== 'android'}
                  <div class="td-acts">
                    <button class="btn btn-au btn-sm" onclick={handleSwitch}>
                      <Icon name="database" size={16} />
                      {t('tools.db.switchDb')}
                    </button>
                    <button class="btn btn-g btn-sm" onclick={handleNew}>
                      <Icon name="plus" size={16} />
                      {t('tools.db.newDb')}
                    </button>
                    <button class="btn btn-r btn-sm" onclick={closeDb}>
                      <Icon name="close" size={16} />
                      {t('tools.db.close')}
                    </button>
                  </div>
                {/if}
                <div class="db-maintenance" style="margin-top:1rem">
                  <div class="sg-title" style="font-size:var(--fs-sm);margin-bottom:.4rem">
                    {t('tools.db.maintenance')}
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:.5rem">
                    <button class="btn btn-sm" onclick={() => rebuildFts()}>
                      {t('tools.db.rebuildFts')}
                    </button>
                    <button class="btn btn-sm" onclick={() => compactDb()}>
                      {t('tools.db.compactDb')}
                    </button>
                  </div>
                  <p class="td-hint" style="margin-top:.35rem">
                    {t('tools.db.maintenanceHint')}
                  </p>
                </div>
              {/if}
              <div class="db-maintenance" style="margin-top:1rem">
                <div class="sg-title" style="font-size:var(--fs-sm);margin-bottom:.4rem">
                  {t('tools.db.apiServer')}
                </div>
                <p class="td-hint" style="margin-bottom:.4rem">
                  {t('tools.db.apiHint')}
                </p>
                <div style="display:flex;flex-direction:column;gap:.35rem">
                  <div style="display:flex;gap:.35rem">
                    <input
                      type="text"
                      class="conv-dir-input"
                      style="flex:1"
                      placeholder="https://api-domain.com"
                      bind:value={customApiInput}
                    />
                    <button class="btn btn-au btn-sm" onclick={saveCustomApi}>
                      {t('common.save')}
                    </button>
                  </div>
                  <input
                    type="password"
                    class="conv-dir-input"
                    placeholder="API Token (Bearer, optional for read-only)"
                    bind:value={apiTokenInput}
                  />
                  {#if isTauri && isRemoteApiMode()}
                    <button class="btn btn-g btn-sm" onclick={switchToLocalDb}>
                      {t('tools.db.openDb')}
                    </button>
                  {/if}
                </div>
              </div>
            {:else}
              {#if app.currentPlatform === 'android'}
                <p class="td-hint">{t('app.dbLoading')}</p>
              {:else}
                <p class="td-hint">{t('tools.db.noDb')}</p>
                <div class="td-acts">
                  <button class="btn btn-au btn-lg" onclick={handleSwitch}>
                    {t('tools.db.openDb')}
                  </button>
                  <button class="btn btn-g btn-lg" onclick={handleNew}>
                    {t('tools.db.newDb')}
                  </button>
                </div>
                <div class="db-maintenance" style="margin-top:1rem">
                  <div class="sg-title" style="font-size:var(--fs-sm);margin-bottom:.4rem">
                    {t('tools.db.apiServer')}
                  </div>
                  <div style="display:flex;flex-direction:column;gap:.35rem">
                    <div style="display:flex;gap:.35rem">
                      <input
                        type="text"
                        class="conv-dir-input"
                        style="flex:1"
                        placeholder="https://api-domain.com"
                        bind:value={customApiInput}
                      />
                      <button class="btn btn-au btn-sm" onclick={saveCustomApi}>
                        {t('common.save')}
                      </button>
                    </div>
                    <input
                      type="password"
                      class="conv-dir-input"
                      placeholder="API Token (Bearer, optional for read-only)"
                      bind:value={apiTokenInput}
                    />
                  </div>
                </div>
              {/if}
            {/if}

            <!-- ── IMPORT ── -->
          {:else if app.toolsTab === 'import'}
            <!-- GitHub Download Section -->
            <div class="github-section">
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
                <button class="btn btn-g" onclick={downloadFromGitHub} disabled={impDownloading}>
                  {impDownloading ? t('tools.imp.downloading') : t('tools.imp.fromGitHub')}
                </button>
              </div>
              <p class="github-help">{t('tools.imp.githubHelp')}</p>
            </div>

            <p class="td-hint">
              {t('tools.imp.hint', { files: '' }).replace(/\.\s*$/, '')}
              <code>Word.txt</code>, <code>WordDef.txt</code>,
              <code>WordSpell.txt</code>, <code>LexEvent.txt</code>, <code>type.txt</code>,
              <code>author.txt</code>, <code>settings.txt</code>.
            </p>
            <div class="file-zone" class:has={impPaths.length > 0}>
              {#if impPaths.length === 0}
                {#if app.currentPlatform === 'android'}
                  <p class="td-hint">
                    {t('tools.imp.androidHint')}
                  </p>
                {:else}
                  <button class="btn btn-au btn-sm" onclick={pickImport}>
                    {t('tools.imp.browseFiles')}
                  </button>
                {/if}
              {:else}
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
                {#if app.currentPlatform !== 'android'}
                  <button class="btn btn-sm" style="margin-top:.3rem" onclick={pickImport}>
                    {t('tools.imp.addMore')}
                  </button>
                {/if}
              {/if}
            </div>
            {#if impPaths.length > 0}
              <button
                class="btn btn-g"
                style="margin-top:.5rem;width:100%"
                onclick={runImport}
                disabled={impRunning || !app.dbOpen}
              >
                {impRunning
                  ? t('tools.imp.importing')
                  : t('tools.imp.importBtn', {
                      count: impPaths.length,
                      unit: tUnit('tools.imp.file', impPaths.length),
                    })}
              </button>
            {/if}
            {#if !app.dbOpen}
              <p class="td-hint td-warn">{t('tools.imp.openDbFirst')}</p>
            {/if}
            {#if impResult}
              <div class="imp-res" class:err={impResult.errors > 0}>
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

            <!-- Text Converter Section — hidden on Android (requires directory picker) -->
            {#if app.currentPlatform !== 'android'}
              <div
                style="border-top: 1px solid var(--border); margin-top: 1rem; padding-top: 1rem;"
              >
                <div class="sg-title" style="font-size:var(--fs-sm);margin-bottom:.4rem">
                  {t('tools.imp.convTitle')}
                </div>
                <p class="td-hint">
                  {t('tools.imp.convHint')} <code>Types.txt</code>, <code>Author.txt</code>,
                  <code>LexEvent.txt</code>, <code>Words.txt</code>, <code>WordSpell.txt</code>,
                  <code>WordDefinition.txt</code>, <code>Settings.txt</code>.
                </p>
                <div class="conv-dir-section">
                  <div class="conv-input-group">
                    <input
                      type="text"
                      class="conv-dir-input"
                      placeholder={t('tools.imp.convPlaceholder')}
                      value={convDir}
                      readonly
                    />
                    <button
                      class="btn btn-au btn-sm"
                      onclick={pickConverterDir}
                      disabled={convRunning}
                    >
                      {t('tools.imp.browse')}
                    </button>
                  </div>
                </div>
                {#if convDir}
                  <button
                    class="btn btn-g btn-sm"
                    style="margin-top:.5rem"
                    onclick={runConverter}
                    disabled={convRunning || !app.dbOpen}
                  >
                    {convRunning ? t('tools.imp.converting') : t('tools.imp.convertBtn')}
                  </button>
                {/if}
                {#if !app.dbOpen}
                  <p class="td-hint td-warn">{t('tools.imp.openDbFirst')}</p>
                {/if}
                {#if convResult}
                  <div class="imp-res" class:err={convResult.errors > 0}>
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
              </div>
            {/if}

            <!-- ── EXPORT ── -->
          {:else if app.toolsTab === 'export'}
            <p class="td-hint">{t('tools.exp.hint')}</p>
            <!-- issue #4: direction selector -->
            <div class="fg" style="margin-bottom:.55rem">
              <p class="td-field-label" id="dir-label">{t('tools.exp.direction')}</p>
              <div class="dir-row" role="group" aria-labelledby="dir-label">
                <button class="dir-btn" class:on={expDir === 'le'} onclick={() => (expDir = 'le')}>
                  {t('tools.exp.dirLE')}
                </button>
                <button class="dir-btn" class:on={expDir === 'el'} onclick={() => (expDir = 'el')}>
                  {t('tools.exp.dirEL')}
                </button>
              </div>
            </div>
            <div class="fg" style="margin-bottom:.65rem">
              <label for="td-exp-event">
                {t('tools.exp.filterByEvent')}
                <span style="opacity:.5">{t('tools.exp.optional')}</span>
              </label>
              <select id="td-exp-event" class="fsel" bind:value={expEvent}>
                <option value="">{t('tools.exp.allWords')}</option>
                {#each app.events as ev}
                  <option value={ev.name}>{ev.name}</option>
                {/each}
              </select>
            </div>
            <button class="btn btn-au" onclick={runExport} disabled={expRunning || !app.dbOpen}>
              {expRunning ? t('tools.exp.generating') : t('tools.exp.exportBtn')}
            </button>
            {#if !app.dbOpen}
              <p class="td-hint td-warn" style="margin-top:.4rem">{t('tools.imp.openDbFirst')}</p>
            {/if}

            <!-- ── SETTINGS ── -->
          {:else if app.toolsTab === 'settings'}
            <!-- Interface Language -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.languageTitle')}</div>
              <div class="dir-row" role="group" aria-label={t('tools.set.languageLabel')}>
                {#each LOCALES as loc}
                  <button
                    class="dir-btn"
                    class:on={i18n.locale === loc.code}
                    onclick={() => setLocale(loc.code)}
                  >
                    {loc.nativeName}
                  </button>
                {/each}
              </div>
            </div>

            <!-- Word list event filter -->
            <div class="settings-group">
              <div class="sg-title">{t('tools.set.wordListFilter')}</div>
              <label class="sg-label" for="td-ev-filter">{t('tools.set.showActiveAt')}</label>
              <div class="ev-picker">
                <button
                  type="button"
                  id="td-ev-filter"
                  class="td-select ev-sel-btn"
                  class:open={evMenuOpen}
                  aria-haspopup="listbox"
                  aria-expanded={evMenuOpen}
                  bind:this={evTriggerEl}
                  onclick={toggleEvMenu}
                >
                  <span class="ev-sel-text">{evFilterLabel}</span>
                </button>
                {#if evMenuOpen}
                  <button
                    type="button"
                    class="ev-backdrop"
                    aria-label={t('app.close')}
                    onclick={() => (evMenuOpen = false)}
                  ></button>
                  <div
                    class="ev-menu"
                    role="listbox"
                    aria-label={t('tools.set.showActiveAt')}
                    style="top: {evMenuRect.top}px; left: {evMenuRect.left}px; width: {evMenuRect.width}px; max-height: calc(100vh - {evMenuRect.top}px - 0.75rem);"
                  >
                    <button
                      type="button"
                      class="ev-opt"
                      class:on={app.prefs.eventFilter === null}
                      role="option"
                      aria-selected={app.prefs.eventFilter === null}
                      onclick={() => selectEventFilter(null)}
                    >
                      {t('tools.set.allWordsOpt')}
                    </button>
                    {#each app.events as ev}
                      <button
                        type="button"
                        class="ev-opt"
                        class:on={app.prefs.eventFilter === ev.id}
                        role="option"
                        aria-selected={app.prefs.eventFilter === ev.id}
                        onclick={() => selectEventFilter(ev.id)}
                      >
                        {ev.name}
                      </button>
                    {/each}
                  </div>
                {/if}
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
              {#if app.prefs.visibleMeta.length === 0}
                <p class="td-hint td-warn" style="margin-top:.3rem">
                  {t('tools.set.noMetaSelected')}
                </p>
              {/if}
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
              <div class="ck-indent" class:ck-disabled={!app.prefs.elShowDetails}>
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

            <!-- App version -->
            <div class="settings-group version-group">
              <span class="version-label">LOD Manager v{appVersion}</span>
              {#if isTauri && app.currentPlatform !== 'android' && app.currentPlatform !== 'ios'}
                {#if app.updateAvailable}
                  <button
                    class="btn btn-sm"
                    style="background: var(--green-g); border-color: var(--green-d); color: var(--green)"
                    onclick={() => installUpdate()}
                    title={t('tools.set.installUpdateTitle')}
                  >
                    {t('tools.set.installUpdate', { version: app.updateVersion })}
                  </button>
                {/if}
                <button
                  class="btn btn-ic btn-ghost btn-sm"
                  onclick={() => checkForUpdate()}
                  title={t('tools.set.checkUpdatesTitle')}
                >
                  <Icon name="update" size={14} />
                </button>
              {/if}
              <button
                class="btn btn-ic btn-ghost btn-sm"
                class:debug-on={app.debugVisible}
                aria-pressed={app.debugVisible}
                onclick={() => (app.debugVisible = !app.debugVisible)}
                title={app.debugVisible ? t('tools.set.hideDebug') : t('tools.set.showDebug')}
              >
                <Icon name="bug" size={14} />
              </button>
            </div>
          {/if}
        </div>
      {/key}
    </div>
  </div>
</div>

<style>
  .debug-on {
    background: var(--gold-g) !important;
    border-color: var(--gold-d) !important;
    color: var(--gold) !important;
  }
  .td-select {
    width: 100%;
    padding: 0.35rem 1.5rem 0.35rem 0.5rem;
    font-size: var(--fs-sm);
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    color: var(--text);
    cursor: pointer;
    margin-top: 0.25rem;
    font-family: inherit;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%238a7e6c'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 8px center;
    background-size: 8px 5px;
    transition: border-color 140ms;
  }
  .ev-picker {
    position: relative;
  }
  .ev-sel-btn {
    display: flex;
    align-items: center;
    text-align: left;
  }
  .ev-sel-btn:hover,
  .ev-sel-btn.open {
    border-color: var(--gold-d);
  }
  .ev-sel-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ev-backdrop {
    position: fixed;
    inset: 0;
    background: transparent;
    border: none;
    z-index: 215;
    cursor: default;
  }
  .ev-menu {
    position: fixed;
    overflow-y: auto;
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-md);
    box-shadow: 0 8px 24px var(--shd-lg);
    padding: 0.25rem;
    z-index: 220;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .ev-opt {
    display: block;
    width: 100%;
    text-align: left;
    background: transparent;
    border: none;
    border-radius: var(--r-sm);
    padding: 0.36rem 0.5rem;
    color: var(--text);
    font-family: inherit;
    font-size: var(--fs-sm);
    cursor: pointer;
    transition:
      background 100ms,
      color 100ms;
  }
  .ev-opt:hover {
    background: var(--sb-hover);
  }
  .ev-opt.on {
    background: var(--gold-g);
    color: var(--gold);
    font-weight: 600;
  }
  @media (max-width: 640px) {
    .ev-opt {
      padding: 0.48rem 0.55rem;
      font-size: var(--fs-md);
    }
  }
  .sg-label {
    font-size: var(--fs-xs);
    color: var(--text2);
    display: block;
  }
  .td-backdrop {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    z-index: 200;
  }
  .td {
    position: fixed;
    right: 0;
    top: 0;
    bottom: 0;
    width: 440px;
    max-width: 94vw;
    background: var(--surf);
    border-left: 1px solid var(--border);
    z-index: 201;
    display: flex;
    flex-direction: column;
    box-shadow: -4px 0 24px var(--shd-lg);
    animation: td-in 160ms ease;
    overflow: hidden;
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
      max-height: calc(100vh - 32px);
      max-height: calc(100dvh - 32px);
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
    overflow: hidden;
    display: flex;
    align-items: flex-end;
    gap: 0;
    padding: 8px 0 0 14px;
    background: var(--sb-bg);
    flex-shrink: 0;
  }
  .td-tabs::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--border2);
    z-index: 3;
    pointer-events: none;
  }
  .td-tab {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    padding: 4px 15px 0;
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
    border: 1px solid var(--border);
    border-bottom: none;
    border-radius: 6px 6px 0 0;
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
    border-color: var(--border2);
  }
  .td-tab.on {
    z-index: 4;
    height: 30px;
    padding-top: 8px;
    transform: translateY(0);
    color: var(--gold);
  }
  .td-tab.on::before {
    background: var(--surf);
    background-clip: padding-box;
    border-color: var(--border2);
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
    border-top-width: 2px;
    border-bottom: none;
    border-radius: 6px 6px 0 0;
    transform: perspective(36px) rotateX(14deg);
    transform-origin: bottom;
    clip-path: inset(0 0 calc(100% - 4.5px) 0 round 0 0 1.5px 1.5px);
  }
  .td-tab.td-tab-close {
    flex: 0 0 96px;
    margin-left: auto;
    margin-right: -46px;
    padding: 4px 46px 0 4px;
  }
  @media (max-width: 640px) {
    .td-tabs {
      background: transparent;
      padding: 6px 0 0 14px;
    }
    .td-tab {
      height: 32px;
      padding: 4px 14px 0;
      font-size: var(--fs-xs);
    }
    .td-tab.td-tab-close {
      padding: 4px 46px 0 4px;
    }
    .td-tab.on {
      height: 34px;
      padding-top: 8px;
    }
  }
  .td-body-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--surf);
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
    font-size: var(--fs-sm);
    color: var(--text2);
    line-height: 1.6;
  }
  .td-hint > code {
    color: var(--gold) !important;
    background: var(--gold-g) !important;
    padding: 1px 5px !important;
    border-radius: var(--r-sm) !important;
    border: 1px solid color-mix(in srgb, var(--gold-d) 50%, transparent) !important;
    font-size: var(--fs-xs) !important;
    font-weight: 400 !important;
    letter-spacing: 0.02em !important;
    white-space: nowrap !important;
  }
  .td-warn {
    color: var(--red);
    margin-top: 0.3rem;
  }
  .td-acts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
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

  /* export direction */
  .dir-row {
    display: flex;
    gap: 0.28rem;
    margin-top: 0.2rem;
  }
  .dir-btn {
    flex: 1;
    height: 28px;
    font-size: var(--fs-xs);
    font-family: inherit;
    border-radius: var(--r-md);
    background: var(--surf2);
    border: 1px solid var(--border);
    color: var(--text2);
    cursor: pointer;
    transition: all 140ms;
  }
  .dir-btn.on {
    background: var(--gold-g);
    border-color: var(--gold-d);
    color: var(--gold);
  }
  .dir-btn:hover:not(.on) {
    background: var(--surf3);
    border-color: var(--border3);
  }

  /* import */
  .file-zone {
    border: 1px dashed var(--border2);
    border-radius: var(--r-lg);
    padding: 0.4rem 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-height: 40px;
    max-height: 240px;
    overflow-y: auto;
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

  /* text converter */
  .conv-dir-section {
    margin: 0.5rem 0;
  }
  .conv-input-group {
    display: flex;
    gap: 0.3rem;
    align-items: stretch;
  }
  .conv-dir-input {
    flex: 1;
    padding: 0.3rem 0.5rem;
    font-size: var(--fs-sm);
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    color: var(--text);
    font-family: inherit;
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
    margin-bottom: 0.8rem;
    padding: 0.6rem 0.7rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: 6px;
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
    border-radius: 4px;
    color: var(--text);
    font-size: var(--fs-sm);
    font-family: inherit;
  }

  .github-input-group .btn {
    flex-shrink: 0;
    white-space: nowrap;
  }

  .github-url-input:focus {
    outline: none;
    border-color: var(--gold);
    box-shadow: 0 0 0 2px var(--gold-t);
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
    border-radius: 3px;
    font-size: var(--fs-xs);
    font-family: inherit;
  }

  .fi-input:focus {
    outline: none;
    box-shadow: 0 0 0 2px var(--gold-t);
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
    border-top: 1px solid var(--border);
    padding-top: 0.6rem;
    margin-top: 0.4rem;
  }
  .version-label {
    font-size: var(--fs-label);
    color: var(--text3);
    letter-spacing: 0.04em;
    text-align: center;
    display: block;
    width: 100%;
  }
</style>
