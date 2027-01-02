import { adapter, isRemoteApiMode, isTauri, setRemoteApiMode } from './api';
import { HttpAdapter, getApiBase } from './api/httpAdapter';
import { formatApiError } from './api/problem';
import {
  getPlatform,
  readBinaryFile,
  writeBinaryFile,
  getAppDataDirPath,
  checkAppUpdate,
  relaunchApp,
} from './tauriBridge';
import type {
  WordListItem,
  WordDetail,
  EventItem,
  TypeItem,
  AuthorItem,
  AppInfo,
  DbStats,
  ELResult,
  SearchMode,
  Tab,
  ImportResult,
  PendingDelete,
  UserPermission,
  UserProfile,
} from '../types';
import { findAffixWord, findWordByName } from './text';
import { t } from './i18n/index.svelte';

// ─── Preferences ─────────────────────────────────────────────────────────────
function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem('lod-prefs') || '{}');
  } catch {
    return {};
  }
}
function savePrefs() {
  localStorage.setItem('lod-prefs', JSON.stringify(app.prefs));
}

const DEFAULT_META = ['type', 'source', 'year', 'rank', 'match', 'event', 'origin'];
const _savedPrefs = loadPrefs();
const _initialMeta: string[] = Array.isArray(_savedPrefs.visibleMeta)
  ? [...(_savedPrefs.visibleMeta as string[])]
  : [...DEFAULT_META];
const _initialDefLangs: string[] = Array.isArray(_savedPrefs.defLangs)
  ? (_savedPrefs.defLangs as string[])
      .map((l) => String(l).trim().toLowerCase())
      .filter((l, i, arr) => l.length > 0 && arr.indexOf(l) === i)
  : [];
if (!_savedPrefs.originMetaMigrated && !_initialMeta.includes('origin')) {
  _initialMeta.push('origin');
}

export type ThemeMode = 'system' | 'light' | 'dark';

function loadThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const saved = localStorage.getItem('lod-theme');
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

export function resolveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

const _initialThemeMode = loadThemeMode();

export const app = $state({
  dbOpen: false,
  dbPath: '',
  remoteApi: isRemoteApiMode(),
  wordCount: 0,
  themeMode: _initialThemeMode,
  theme: resolveTheme(_initialThemeMode),
  isAdmin: isTauri as boolean,
  currentUser: null as UserProfile | null,
  userApiSupported: false,
  readonly: isTauri ? localStorage.getItem('lod-ro') === '1' : true,
  tab: 'words' as Tab,
  words: [] as WordListItem[],
  filteredWords: [] as WordListItem[],
  searchQ: '',
  typeFilter: '',
  curWord: null as WordDetail | null,
  loadingWordId: null as number | null,
  curEvent: null as EventItem | null,
  types: [] as TypeItem[],
  authors: [] as AuthorItem[],
  events: [] as EventItem[],
  panel: 'welcome' as string,
  editing: false,
  history: [] as Array<{ tab: Tab; id: number }>,
  historyIdx: -1,
  toolsOpen: false,
  toolsTab: 'settings' as 'import' | 'export' | 'database' | 'settings' | 'history',
  newSignal: 0,
  mobileShowList: true,
  mobileListCollapsed: false,
  toast: null as {
    msg: string;
    kind: 'ok' | 'err' | 'info';
    actionLabel?: string;
    onAction?: () => void;
  } | null,
  pendingDelete: null as PendingDelete | null,
  searchMode: 'le' as SearchMode, // Loglan headword or definition search
  availableDefLangs: [] as string[],
  elQuery: '',
  elResults: [] as ELResult[],
  elSearching: false,
  elFtsReady: false, // FTS index populated
  toastTimer: 0,
  dbStats: null as DbStats | null,
  currentPlatform: 'unknown' as string,
  suggestImport: false, // set true when DB opened/created empty
  updateAvailable: false,
  updateVersion: '',
  updateDownloading: false,
  updateProgress: 0,
  debugLog: [] as string[],
  debugVisible: false,
  impResult: null as ImportResult | null,
  prefs: {
    showTypeTag: (loadPrefs().showTypeTag ?? true) as boolean,
    showDefCount: (loadPrefs().showDefCount ?? true) as boolean,
    ...loadPrefs(),
    visibleMeta: _initialMeta,
    defLangs: _initialDefLangs,
    originMetaMigrated: true,
    elShowSnippet: (loadPrefs().elShowSnippet ?? true) as boolean,
    elShowGrammar: (loadPrefs().elShowGrammar ?? true) as boolean,
    elShowType: (loadPrefs().elShowType ?? true) as boolean,
    elShowCount: (loadPrefs().elShowCount ?? true) as boolean,
    elUseLike: (loadPrefs().elUseLike ?? false) as boolean,
    elUseKeywords: (loadPrefs().elUseKeywords ?? true) as boolean,
    elShowDetails: (loadPrefs().elShowDetails ?? true) as boolean,
    eventFilter: (loadPrefs().eventFilter ?? null) as number | null,
    showTooltips: (loadPrefs().showTooltips ?? true) as boolean,
    autoCollapseList: (loadPrefs().autoCollapseList ?? false) as boolean,
    autoOpenOnScroll: (loadPrefs().autoOpenOnScroll ?? true) as boolean,
    autoSearchLang: (loadPrefs().autoSearchLang ?? false) as boolean,
    defOpenDefs: (loadPrefs().defOpenDefs ?? true) as boolean,
    defOpenUsedIn: (loadPrefs().defOpenUsedIn ?? false) as boolean,
    defOpenParents: (loadPrefs().defOpenParents ?? true) as boolean,
    defOpenChildren: (loadPrefs().defOpenChildren ?? true) as boolean,
    editorName: (loadPrefs().editorName ?? '') as string,
    autoSyncOnOpen: (loadPrefs().autoSyncOnOpen ?? false) as boolean,
  } as {
    showTypeTag: boolean;
    showDefCount: boolean;
    visibleMeta: string[];
    defLangs: string[];
    elShowSnippet: boolean;
    elShowGrammar: boolean;
    elShowType: boolean;
    elShowCount: boolean;
    elUseLike: boolean;
    elUseKeywords: boolean;
    elShowDetails: boolean;
    eventFilter: number | null;
    showTooltips: boolean;
    autoCollapseList: boolean;
    autoOpenOnScroll: boolean;
    autoSearchLang: boolean;
    defOpenDefs: boolean;
    defOpenUsedIn: boolean;
    defOpenParents: boolean;
    defOpenChildren: boolean;
    editorName: string;
    autoSyncOnOpen: boolean;
    originMetaMigrated?: boolean;
  },
});

export function expandMobileList() {
  app.mobileListCollapsed = false;
}

let _ftsUnlisten: (() => void) | null = null;
let _settingsSyncTimer = 0;

function scheduleUserSettingsSync() {
  if (!app.userApiSupported || !app.currentUser || app.currentUser.id === 0) return;
  if (!app.remoteApi && isTauri) return;
  if (!adapter.saveUserSettings) return;
  clearTimeout(_settingsSyncTimer);
  _settingsSyncTimer = window.setTimeout(() => {
    void adapter
      .saveUserSettings?.({
        theme: app.theme,
        readonly: app.readonly,
        prefs: app.prefs,
      })
      .catch(() => {});
  }, 600);
}

export function can(perm: UserPermission): boolean {
  if (isTauri && !app.remoteApi) return true;
  const user = app.currentUser;
  if (user) {
    if (!user.is_active) return false;
    if (Array.isArray(user.permissions)) return user.permissions.includes(perm);
    return false;
  }
  return false;
}

export async function loadCurrentUser(): Promise<UserProfile | null> {
  if (isTauri && !app.remoteApi) {
    app.currentUser = null;
    app.userApiSupported = false;
    app.isAdmin = true;
    return null;
  }
  if (!adapter.getCurrentUser) {
    app.currentUser = null;
    app.userApiSupported = false;
    return null;
  }
  try {
    const me = await adapter.getCurrentUser();
    app.userApiSupported = true;
    app.currentUser = me;
    if (me) {
      app.isAdmin =
        me.is_active &&
        (Array.isArray(me.permissions) ? me.permissions.includes('words:write') : false);
      const s = me.settings;
      if (s && typeof s === 'object') {
        if (s.theme === 'dark' || s.theme === 'light' || s.theme === 'system') {
          setThemeMode(s.theme, false);
        }
        if (s.prefs && typeof s.prefs === 'object') {
          Object.assign(app.prefs, s.prefs);
          savePrefs();
        }
      }
      return me;
    }
    app.isAdmin = false;
    return null;
  } catch (e) {
    app.currentUser = null;
    app.userApiSupported = false;
    app.isAdmin = false;
    const msg = formatApiError(e);
    if (msg) toast(msg, 'err');
    return null;
  }
}

export async function updateDisplayName(displayName: string): Promise<boolean> {
  const trimmed = displayName.trim();
  if (!trimmed || !adapter.updateCurrentUser || !app.currentUser || app.currentUser.id === 0) {
    return false;
  }
  try {
    const updated = await adapter.updateCurrentUser({ display_name: trimmed });
    app.currentUser = updated;
    toast(t('users.profileSaved'), 'ok');
    return true;
  } catch (e) {
    toast(formatApiError(e), 'err');
    return false;
  }
}

export function setPref<K extends keyof typeof app.prefs>(k: K, v: (typeof app.prefs)[K]) {
  app.prefs[k] = v;
  savePrefs();
  scheduleUserSettingsSync();
}
export function toggleMetaField(field: string) {
  const idx = app.prefs.visibleMeta.indexOf(field);
  if (idx >= 0) app.prefs.visibleMeta = app.prefs.visibleMeta.filter((f) => f !== field);
  else app.prefs.visibleMeta = [...app.prefs.visibleMeta, field];
  savePrefs();
  scheduleUserSettingsSync();
}

export function toggleDefLang(lang: string) {
  const norm = lang.trim().toLowerCase();
  if (!norm) return;
  if (app.prefs.defLangs.includes(norm)) {
    app.prefs.defLangs = app.prefs.defLangs.filter((l) => l !== norm);
  } else {
    app.prefs.defLangs = [...app.prefs.defLangs, norm];
  }
  savePrefs();
  scheduleUserSettingsSync();
  if (app.searchMode === 'el' && app.elQuery.trim()) {
    searchDefinitionsNow(app.elQuery);
  }
}

export function clearDefLangs() {
  app.prefs.defLangs = [];
  savePrefs();
  scheduleUserSettingsSync();
  if (app.searchMode === 'el' && app.elQuery.trim()) {
    searchDefinitionsNow(app.elQuery);
  }
}

export function applyThemeToDocument(theme: 'dark' | 'light', mode: ThemeMode = app.themeMode) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
  if (typeof window !== 'undefined') {
    const bridge = (window as Window & { AndroidThemeBridge?: { setTheme?: (t: string) => void } })
      .AndroidThemeBridge;
    bridge?.setTheme?.(mode === 'system' ? 'system' : theme);
  }
}

export function setThemeMode(mode: ThemeMode, syncServer = true) {
  app.themeMode = mode;
  app.theme = resolveTheme(mode);
  localStorage.setItem('lod-theme', mode);
  const root = document.documentElement;
  root.classList.add('theme-switching');
  applyThemeToDocument(app.theme, mode);
  void root.offsetHeight;
  requestAnimationFrame(() => {
    root.classList.remove('theme-switching');
  });
  if (syncServer) scheduleUserSettingsSync();
}

export function toggleTheme() {
  const order: ThemeMode[] = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(app.themeMode) + 1) % order.length] ?? 'system';
  setThemeMode(next);
}
export function toggleReadonly() {
  if (!app.isAdmin) {
    toast(t('toast.adminOnly'), 'info');
    return;
  }
  app.readonly = !app.readonly;
  localStorage.setItem('lod-ro', app.readonly ? '1' : '0');
}
export function logDebug(msg: string) {
  const timestamp = new Date().toLocaleTimeString();
  app.debugLog = [...app.debugLog.slice(-199), `[${timestamp}] ${msg}`];
}

export function toast(
  msg: string,
  kind: 'ok' | 'err' | 'info' = 'ok',
  opts?: { actionLabel?: string; onAction?: () => void; duration?: number }
) {
  if (kind === 'err') {
    logDebug(`[ERR] ${msg}`);
  } else if (kind === 'info') {
    logDebug(`[INFO] ${msg}`);
  }
  clearTimeout(app.toastTimer);
  const next: NonNullable<typeof app.toast> = { msg, kind };
  if (opts?.actionLabel && opts.onAction) {
    next.actionLabel = opts.actionLabel;
    next.onAction = opts.onAction;
  }
  app.toast = next;
  const duration = opts?.duration ?? (opts?.onAction ? 8500 : 2800);
  app.toastTimer = setTimeout(() => {
    app.toast = null;
  }, duration) as unknown as number;
}

export function requestDelete(req: PendingDelete) {
  if (app.readonly || !app.isAdmin) return;
  app.pendingDelete = req;
}

export function cancelPendingDelete() {
  app.pendingDelete = null;
}

export async function confirmPendingDelete() {
  const req = app.pendingDelete;
  app.pendingDelete = null;
  if (!req) return;
  try {
    await req.onConfirm();
  } catch (e) {
    toast(String(e), 'err');
  }
}

function getActor(): string | undefined {
  if (app.remoteApi && app.currentUser?.display_name?.trim()) {
    return app.currentUser.display_name.trim();
  }
  const name = app.prefs.editorName.trim();
  return name || undefined;
}

export async function restoreChange(changeId: number) {
  if (app.readonly || !app.isAdmin || !adapter.restoreChange) return;
  try {
    const res = await adapter.restoreChange(changeId, getActor());
    if (res.entity_type === 'word') {
      await loadWords();
      await selectWord(res.entity_id, false);
    } else if (res.entity_type === 'definition') {
      const targetWordId = res.word_id ?? app.curWord?.id;
      if (targetWordId) {
        app.curWord = await adapter.getWord(targetWordId);
      }
      await loadWords();
    } else if (res.entity_type === 'event') {
      await loadEvents();
      await selectEvent(res.entity_id, false);
    } else if (res.entity_type === 'type') {
      await loadTypes();
    } else if (res.entity_type === 'author') {
      await loadAuthors();
    }
    toast(t('toast.restored'), 'ok');
  } catch (e) {
    toast(String(e), 'err');
  }
}

/// Ask Rust for the canonical default DB path (app_data_dir/lod.db).
/// This works reliably on Android where JS path construction can mismatch.
export async function getDefaultDbPath(): Promise<string> {
  if (!isTauri) return '';
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke('get_default_db_path');
}

export async function initWebMode() {
  app.dbOpen = true;
  app.dbPath =
    getApiBase() || (typeof window !== 'undefined' ? window.location.origin : 'Remote API');
  try {
    // Editing in Web requires Telegram initData or an API token.
    await loadCurrentUser();

    // Web and TMA always start in safe read-only mode upon launch
    app.readonly = true;
    await loadAll();
    await autoSelectLatestEvent();
    loadDbStats().catch(() => {});
    checkFts().catch(() => {});
  } catch (e) {
    console.error('initWebMode failed:', e);
    toast(t('toast.failedToLoad', { err: String(e) }), 'err');
  }
}

export function setRemoteApi(enabled: boolean) {
  setRemoteApiMode(enabled);
  app.remoteApi = enabled;
}

export async function openDb(path: string) {
  if (!isTauri || (!path && isRemoteApiMode())) {
    await initWebMode();
    return;
  }
  setRemoteApi(false);
  app.currentUser = null;
  app.userApiSupported = false;
  app.isAdmin = true;
  // Android file picker returns content:// URIs which SQLite cannot open
  // directly. Copy the file into app_data_dir as lod.db (the canonical path)
  // so that it survives app restarts and updates.
  let actualPath = path;
  if (path.startsWith('content://')) {
    try {
      const bytes = await readBinaryFile(path);
      const destName = 'lod.db';
      await writeBinaryFile(destName, bytes);
      const dir = await getAppDataDirPath();
      actualPath = dir.endsWith('/') ? `${dir}${destName}` : `${dir}/${destName}`;
    } catch (e) {
      throw new Error(t('toast.androidReadErr', { err: String(e) }));
    }
  }
  const { invoke } = await import('@tauri-apps/api/core');
  if (!_ftsUnlisten) {
    const { listen } = await import('@tauri-apps/api/event');
    _ftsUnlisten = await listen('fts-ready', () => {
      app.elFtsReady = true;
    });
  }
  const info: AppInfo = await invoke('open_database', { path: actualPath });
  app.dbOpen = true;
  app.dbPath = info.db_path;
  // Only persist non-Android paths; Android always derives path from app_data_dir
  if (!actualPath.startsWith('content://')) {
    localStorage.setItem('lod-last-db', actualPath);
  }
  await loadAll();
  await autoSelectLatestEvent();
  app.panel = 'welcome';
  logDebug(`[DB] Opened (${app.words.length} words)`);
  toast(t('toast.opened', { count: app.words.length.toLocaleString() }), 'ok');
  if (app.words.length === 0) app.suggestImport = true;
  checkFts().catch(() => {});
  loadDbStats().catch(() => {});
  if (!isRemoteApiMode()) {
    Promise.all([import('./api/httpAdapter'), import('./sync.svelte')])
      .then(
        async ([
          { getApiBase, getApiToken },
          { syncState, hydrateSyncState, remoteAheadCount, checkSyncStatus, runTwoWaySync },
        ]) => {
          hydrateSyncState();
          if (!getApiBase()) return;
          const status = await checkSyncStatus();
          if (status && app.prefs.autoSyncOnOpen && !syncState.resetRequired) {
            if (remoteAheadCount() === 0 && !getApiToken()) return;
            await runTwoWaySync();
          }
        }
      )
      .catch(() => {});
  }
}

export async function createDb(path: string) {
  if (!isTauri) return;
  const { invoke } = await import('@tauri-apps/api/core');
  const info: AppInfo = await invoke('create_database', { path });
  setRemoteApi(false);
  app.currentUser = null;
  app.userApiSupported = false;
  app.isAdmin = true;
  app.dbOpen = true;
  app.dbPath = info.db_path;
  localStorage.setItem('lod-last-db', path);
  await loadAll();
  await autoSelectLatestEvent();
  app.panel = 'welcome';
  logDebug('[DB] Created new database');
  toast(t('toast.newDbCreated'), 'ok');
  app.suggestImport = true;
}

export function getLastDbPath(): string {
  return localStorage.getItem('lod-last-db') || '';
}

export function closeDb() {
  app.dbOpen = false;
  app.dbPath = '';
  app.wordCount = 0;
  app.words = [];
  app.filteredWords = [];
  app.types = [];
  app.authors = [];
  app.events = [];
  app.curWord = null;
  app.loadingWordId = null;
  app.curEvent = null;
  app.panel = 'welcome';
  app.mobileShowList = true;
  app.editing = false;
  app.tab = 'words';
  app.history = [];
  app.historyIdx = -1;
  app.dbStats = null;
  app.availableDefLangs = [];
  localStorage.removeItem('lod-last-db');
}

export async function loadDbStats() {
  app.dbStats = await adapter.getDbStats();
}

export async function loadDefinitionLanguages() {
  if (!app.dbOpen || !adapter.getDefinitionLanguages) {
    app.availableDefLangs = [];
    return;
  }
  try {
    const langs = await adapter.getDefinitionLanguages();
    app.availableDefLangs = Array.isArray(langs) ? langs : [];
  } catch {
    app.availableDefLangs = [];
  }
}

async function loadAll() {
  try {
    await Promise.allSettled([
      loadWords(),
      loadTypes(),
      loadEvents(),
      loadAuthors(),
      loadDefinitionLanguages(),
    ]);
  } catch (e) {
    console.error('loadAll:', e);
  }
}

export async function loadWords() {
  try {
    const words = await adapter.getWords({
      q: '',
      typeFilter: '',
      eventId: app.prefs.eventFilter ?? null,
    });
    app.words = Array.isArray(words) ? words : [];
    app.wordCount = app.words.length;
    applyFilter();
  } catch (error) {
    console.error('loadWords: error:', error);
    app.words = [];
    app.wordCount = 0;
    applyFilter();
  }
}

if ('onLog' in adapter) {
  adapter.onLog = (msg: string) => logDebug(`[API] ${msg}`);
}

if ('onRevalidate' in adapter) {
  adapter.onRevalidate = (key: string, data: unknown) => {
    if (key.startsWith('words_')) {
      const freshWords = data as WordListItem[];
      if (
        freshWords &&
        (freshWords.length !== app.words.length ||
          freshWords[0]?.id !== app.words[0]?.id ||
          freshWords[freshWords.length - 1]?.id !== app.words[app.words.length - 1]?.id)
      ) {
        app.words = freshWords;
        app.wordCount = app.words.length;
        applyFilter();
      }
    }
  };
}

// Reactive derived — tracks app.events and app.prefs.eventFilter automatically.
export const getActiveEvent = () =>
  app.prefs.eventFilter ? (app.events.find((e) => e.id === app.prefs.eventFilter) ?? null) : null;

// Cache for type-group lookups so applyFilter doesn't scan app.types on every word
const _typeGroupCache = new Map<string, string | undefined>();
let _typeGroupCacheStamp = 0;

function filterWordsList(qRaw: string, tf: string): WordListItem[] {
  if (!app.words) return [];
  const q = qRaw.trim().toLowerCase();
  if (!q && !tf) return app.words;
  let ws = app.words;
  if (q) {
    if (q.includes('*') || q.includes('?')) {
      const endAnchor = q.includes('*') ? '$' : '';
      const pat = new RegExp(
        `^${q
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.')}${endAnchor}`,
        'i'
      );
      ws = ws.filter((w) => pat.test(w.name));
    } else {
      ws = ws.filter((w) => w.name.toLowerCase().startsWith(q));
    }
  }
  if (tf) {
    if (tf.startsWith('__g__')) {
      const g = tf.slice(5);
      if (_typeGroupCacheStamp !== app.types.length) {
        _typeGroupCache.clear();
        for (const t of app.types) _typeGroupCache.set(t.name, t.group_ || undefined);
        _typeGroupCacheStamp = app.types.length;
      }
      ws = ws.filter((w) => w.type_name !== null && _typeGroupCache.get(w.type_name) === g);
    } else {
      ws = ws.filter((w) => w.type_name === tf);
    }
  }
  return ws;
}

export function applyFilter() {
  app.filteredWords = filterWordsList(app.searchQ, app.typeFilter);
}

export async function selectWord(id: number, pushHist = true) {
  if (!id) return;
  if (app.loadingWordId === id) return;
  app.loadingWordId = id;
  app.tab = 'words';
  try {
    const word: WordDetail = await adapter.getWord(id);
    if (app.loadingWordId !== id) return;
    app.curWord = word;
    app.editing = false;
    app.panel = 'word';
    if (app.prefs.autoCollapseList && typeof window !== 'undefined' && window.innerWidth <= 640) {
      app.mobileListCollapsed = true;
    }
    if (pushHist) pushHistory({ tab: 'words', id });
  } catch (error) {
    console.error('selectWord: error:', error);
    toast(t('toast.wordNotFound'), 'err');
    if (app.loadingWordId === id) app.mobileShowList = true;
  } finally {
    if (app.loadingWordId === id) app.loadingWordId = null;
  }
}

function getAffixTypeSet(): Set<string> {
  const affixTypes = new Set<string>(['Afx', 'Affix']);
  for (const t of app.types) {
    if (t.type_x === 'Affix' || t.group_ === 'Affix') {
      affixTypes.add(t.name);
    }
  }
  return affixTypes;
}

export async function selectWordByName(name: string) {
  const affixTypes = getAffixTypeSet();
  const w = findWordByName(app.words, name, affixTypes);
  if (w) {
    await selectWord(w.id);
    return;
  }
  const clean = name.trim().replace(/^-+|-+$/g, '');
  if (!clean) return;
  try {
    const q = clean.includes('*') || clean.includes('?') ? clean : `*${clean}*`;
    const matches = await adapter.getWords({
      q,
      typeFilter: '',
      eventId: null,
    });
    const exact = findWordByName(matches, name, affixTypes);
    if (exact) {
      await selectWord(exact.id);
    }
  } catch (error) {
    console.error('selectWordByName: error:', error);
  }
}

export async function selectAffixByName(affix: string) {
  const affixTypes = getAffixTypeSet();

  const found = findAffixWord(app.words, affix, affixTypes);
  if (found) {
    await selectWord(found.id);
    return;
  }

  const clean = affix.trim().replace(/^-+|-+$/g, '');
  if (!clean) return;

  try {
    const q = clean.includes('*') || clean.includes('?') ? clean : `*${clean}*`;
    const matches = await adapter.getWords({
      q,
      typeFilter: '',
      eventId: null,
    });
    const dbMatch = findAffixWord(matches, affix, affixTypes);
    if (dbMatch) {
      await selectWord(dbMatch.id);
      return;
    }
  } catch (error) {
    console.error('selectAffixByName: error:', error);
  }

  // Fallback to search filter
  app.tab = 'words';
  app.searchQ = clean;
  applyFilter();
  const filteredMatch = findAffixWord(app.filteredWords, affix, affixTypes) ?? app.filteredWords[0];
  if (filteredMatch) {
    await selectWord(filteredMatch.id);
  }
}

export async function saveWord(id: number | null, data: object) {
  if (app.readonly || !app.isAdmin) return;
  const w: WordDetail = await adapter.saveWord(id, data, getActor());
  toast(id ? t('toast.saved') : t('toast.created'), 'ok');
  app.curWord = w;
  app.editing = false;
  app.panel = 'word';
  await loadWords();
}

export async function deleteWord(id: number) {
  if (app.readonly || !app.isAdmin) return;
  const changeId = await adapter.deleteWord(id, getActor());
  if (typeof changeId === 'number' && adapter.restoreChange) {
    toast(t('toast.deleted'), 'ok', {
      actionLabel: t('toast.undo'),
      onAction: () => void restoreChange(changeId),
    });
  } else {
    toast(t('toast.deleted'), 'ok');
  }
  app.curWord = null;
  app.panel = 'welcome';
  app.mobileShowList = true;
  await loadWords();
}

export async function saveDef(id: number | null, wordId: number, data: object) {
  if (app.readonly || !app.isAdmin) return;
  app.curWord = await adapter.saveDefinition(id, wordId, data, getActor());
  toast(id ? t('toast.updated') : t('toast.added'), 'ok');
}

export async function deleteDef(id: number, wordId: number) {
  if (app.readonly || !app.isAdmin) return;
  const res = await adapter.deleteDefinition(id, wordId, getActor());
  if ('word' in res && 'change_id' in res) {
    app.curWord = res.word;
    if (adapter.restoreChange) {
      toast(t('toast.deleted'), 'ok', {
        actionLabel: t('toast.undo'),
        onAction: () => void restoreChange(res.change_id),
      });
    } else {
      toast(t('toast.deleted'), 'ok');
    }
  } else {
    app.curWord = res;
    toast(t('toast.deleted'), 'ok');
  }
}

export async function loadEvents() {
  try {
    const evs = await adapter.getEvents();
    app.events = Array.isArray(evs) ? evs : [];
  } catch (e) {
    console.error('loadEvents error:', e);
    app.events = [];
  }
}

// Automatically select the latest event if no filter is set
export function getLatestEvent(): EventItem | undefined {
  if (!app.events || app.events.length === 0) return undefined;
  const eventsWithDate = app.events.filter(
    (e) => e.date !== null && e.date.trim() !== '' && !Number.isNaN(new Date(e.date).getTime())
  );
  if (eventsWithDate.length > 0) {
    return [...eventsWithDate].sort(
      (a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime()
    )[0];
  }
  return [...app.events].sort((a, b) => b.id - a.id)[0];
}

export async function autoSelectLatestEvent() {
  if (!app.events || app.events.length === 0) return;

  // Only auto-select if user hasn't already set a filter
  if (app.prefs.eventFilter !== null) return;

  const latestEvent = getLatestEvent();
  if (latestEvent) {
    setPref('eventFilter', latestEvent.id);
    await loadWords(); // Refresh word list with new filter
  }
}

export async function selectEvent(id: number, pushHist = true) {
  app.curEvent = app.events.find((e) => e.id === id) || null;
  app.editing = false;
  app.panel = 'event';
  app.tab = 'events';
  app.mobileShowList = false;
  if (app.prefs.autoCollapseList && typeof window !== 'undefined' && window.innerWidth <= 640) {
    app.mobileListCollapsed = true;
  }
  if (pushHist) pushHistory({ tab: 'events', id });
}

export async function saveEvent(id: number | null, data: object) {
  if (app.readonly || !app.isAdmin) return;
  if (adapter.saveEvent) {
    const ev = await adapter.saveEvent(id, data, getActor());
    toast(id ? t('toast.saved') : t('toast.created'), 'ok');
    await loadEvents();
    app.curEvent = app.events.find((e) => e.id === ev.id) || null;
    app.editing = false;
    app.panel = 'event';
  } else if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    const ev: EventItem = await invoke('save_event', { id, data, actor: getActor() ?? null });
    toast(id ? t('toast.saved') : t('toast.created'), 'ok');
    await loadEvents();
    app.curEvent = app.events.find((e) => e.id === ev.id) || null;
    app.editing = false;
    app.panel = 'event';
  }
}

export async function deleteEvent(id: number) {
  if (app.readonly || !app.isAdmin) return;
  let changeId: number | void = undefined;
  if (adapter.deleteEvent) {
    changeId = await adapter.deleteEvent(id, getActor());
  } else if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    changeId = await invoke('delete_event', { id, actor: getActor() ?? null });
  }
  if (typeof changeId === 'number' && adapter.restoreChange) {
    toast(t('toast.deleted'), 'ok', {
      actionLabel: t('toast.undo'),
      onAction: () => void restoreChange(changeId),
    });
  } else {
    toast(t('toast.deleted'), 'ok');
  }
  app.curEvent = null;
  app.panel = 'welcome';
  app.mobileShowList = true;
  await loadEvents();
}

export async function loadTypes() {
  try {
    const types = await adapter.getTypes();
    app.types = Array.isArray(types) ? types : [];
  } catch (e) {
    console.error('loadTypes error:', e);
    app.types = [];
  }
}

export async function saveType(id: number | null, data: object) {
  if (app.readonly || !app.isAdmin) return;
  if (adapter.saveType) {
    app.types = await adapter.saveType(id, data, getActor());
  } else if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    app.types = await invoke('save_type', { id, data, actor: getActor() ?? null });
  }
  toast(id ? t('toast.updated') : t('toast.created'), 'ok');
}

export async function deleteType(id: number) {
  if (app.readonly || !app.isAdmin) return;
  let changeId: number | undefined;
  if (adapter.deleteType) {
    const res = await adapter.deleteType(id, getActor());
    if (Array.isArray(res)) {
      app.types = res;
    } else {
      app.types = res.types;
      changeId = res.change_id;
    }
  } else if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    const res: { types: TypeItem[]; change_id: number } = await invoke('delete_type', {
      id,
      actor: getActor() ?? null,
    });
    app.types = res.types;
    changeId = res.change_id;
  }
  if (typeof changeId === 'number' && adapter.restoreChange) {
    toast(t('toast.deleted'), 'ok', {
      actionLabel: t('toast.undo'),
      onAction: () => void restoreChange(changeId),
    });
  } else {
    toast(t('toast.deleted'), 'ok');
  }
}

export async function loadAuthors() {
  try {
    const authors = await adapter.getAuthors();
    app.authors = Array.isArray(authors) ? authors : [];
  } catch (e) {
    console.error('loadAuthors error:', e);
    app.authors = [];
  }
}

export async function saveAuthor(id: number | null, data: object) {
  if (app.readonly || !app.isAdmin) return;
  if (adapter.saveAuthor) {
    app.authors = await adapter.saveAuthor(id, data, getActor());
  } else if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    app.authors = await invoke('save_author', { id, data, actor: getActor() ?? null });
  }
  toast(id ? t('toast.updated') : t('toast.added'), 'ok');
}

export async function deleteAuthor(id: number) {
  if (app.readonly || !app.isAdmin) return;
  let changeId: number | undefined;
  if (adapter.deleteAuthor) {
    const res = await adapter.deleteAuthor(id, getActor());
    if (Array.isArray(res)) {
      app.authors = res;
    } else {
      app.authors = res.authors;
      changeId = res.change_id;
    }
  } else if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    const res: { authors: AuthorItem[]; change_id: number } = await invoke('delete_author', {
      id,
      actor: getActor() ?? null,
    });
    app.authors = res.authors;
    changeId = res.change_id;
  }
  if (typeof changeId === 'number' && adapter.restoreChange) {
    toast(t('toast.deleted'), 'ok', {
      actionLabel: t('toast.undo'),
      onAction: () => void restoreChange(changeId),
    });
  } else {
    toast(t('toast.deleted'), 'ok');
  }
}

export async function importFiles(paths: string[], fileNames?: string[]) {
  if (!isTauri) {
    throw new Error(t('toast.importDesktopOnly'));
  }
  const { invoke } = await import('@tauri-apps/api/core');

  // Check for different URI types
  const hasContentUris = paths.some(
    (p) => p.startsWith('content://') || p.startsWith('msf:') || p.includes('%3A')
  );
  const hasGitHubUris = paths.some((p) => p.startsWith('github://'));

  let result;
  if (hasGitHubUris) {
    const files: [string, string][] = [];
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      if (!p || !p.startsWith('github://')) continue;

      const colonIndex = p.indexOf(':', 9);
      if (colonIndex === -1) continue;

      const name = p.substring(9, colonIndex);
      const content = p.substring(colonIndex + 1);

      files.push([name, content]);
    }
    result = await invoke('import_lod_contents', { files });
  } else if (hasContentUris) {
    const files: [string, string][] = [];
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      if (!p) continue;
      let name = fileNames?.[i];
      if (!name) {
        if (p.startsWith('content://')) {
          const decoded = decodeURIComponent(p);
          const uriParts = decoded.split('/');
          const lastPart = uriParts[uriParts.length - 1];
          const cleanName = lastPart?.split('?')[0]?.split('#')[0] || '';
          if (cleanName && (cleanName.includes('.') || cleanName.length > 10)) {
            name = cleanName;
          } else {
            const docId = uriParts.find((part) => part.includes('document'))?.split('document/')[1];
            name = docId ? `file_${docId}.txt` : `android_file_${Date.now()}_${i}.txt`;
          }
        } else {
          name = p.split(/[/\\]/).pop() || `file_${i}.txt`;
        }
      }
      if (!name.endsWith('.txt')) name = `${name}.txt`;
      try {
        const bytes = await readBinaryFile(p);
        const text = new TextDecoder('utf-8').decode(bytes);
        files.push([name, text]);
      } catch (e) {
        console.warn('Could not read import file:', p, e);
      }
    }
    result = await invoke('import_lod_contents', { files });
  } else {
    result = await invoke('import_lod_files', { paths });
  }
  await loadAll();
  await autoSelectLatestEvent();
  loadDbStats().catch(() => {});
  return result;
}

export async function convertTextFiles(textDir: string): Promise<ImportResult> {
  if (!isTauri) {
    throw new Error(t('toast.converterDesktopOnly'));
  }
  const { invoke } = await import('@tauri-apps/api/core');
  const result = (await invoke('convert_text_files', { textDir })) as ImportResult;
  await loadAll();
  await autoSelectLatestEvent();
  loadDbStats().catch(() => {});
  return result;
}

export async function exportHtmlContent(
  eventName: string | null,
  language: string | null = null
): Promise<string> {
  if (!isRemoteApiMode() && isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    return (await invoke('export_html', { eventName, language })) as string;
  }
  const http = adapter instanceof HttpAdapter ? adapter : new HttpAdapter();
  return http.exportHtml(eventName, language);
}

export async function exportHtmlToFile(
  path: string,
  eventName: string | null,
  language: string | null = null
): Promise<void> {
  if (!isTauri) {
    throw new Error(t('toast.exportDesktopOnly'));
  }
  if (isRemoteApiMode()) {
    const html = await exportHtmlContent(eventName, language);
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    await writeFile(path, new TextEncoder().encode(html));
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('export_html_to_file', { path, eventName, language });
}

export async function getDefinitionLanguages(): Promise<string[]> {
  if (!adapter.getDefinitionLanguages) return [];
  return adapter.getDefinitionLanguages();
}

export async function exportSqliteToFile(path: string, languages: string[]): Promise<number> {
  if (!isTauri || isRemoteApiMode()) {
    throw new Error(t('toast.exportDesktopOnly'));
  }
  const { invoke } = await import('@tauri-apps/api/core');
  return (await invoke('export_sqlite_to_file', { path, languages })) as number;
}

// ─── E→L Search ──────────────────────────────────────────────────────────────

let _elTimer = 0;
let _elReqSeq = 0;
export function setSearchMode(mode: SearchMode) {
  app.searchMode = mode;
  app.elResults = [];
  if (mode === 'le') {
    app.elQuery = '';
  }
}

export async function checkFts() {
  if (!app.dbOpen) return;
  app.elFtsReady = adapter.ftsIsReady ? await adapter.ftsIsReady() : true;
}

export async function rebuildFts() {
  if (!app.dbOpen) return;
  toast(t('toast.rebuildingFts'), 'info');
  try {
    const count: number = adapter.rebuildFts ? await adapter.rebuildFts() : 0;
    app.elFtsReady = true;
    toast(t('toast.ftsReady', { count: count.toLocaleString() }), 'ok');
  } catch (e) {
    toast(String(e), 'err');
  }
}

export async function compactDb() {
  if (!app.dbOpen) return;
  toast(t('toast.compactingDb'), 'info');
  try {
    const size: string = adapter.compactDb ? await adapter.compactDb() : '0 B';
    toast(t('toast.dbCompacted', { size }), 'ok');
  } catch (e) {
    toast(String(e), 'err');
  }
}

export function searchDefinitionsDebounced(q: string) {
  app.elQuery = q;
  clearTimeout(_elTimer);
  if (!q.trim()) {
    app.elResults = [];
    return;
  }
  _elTimer = setTimeout(() => searchDefinitionsNow(q), 250) as unknown as number;
}

let _autoSwitchTimer = 0;

export function autoCheckLoglanFallback(q: string) {
  clearTimeout(_autoSwitchTimer);
  const trimmed = q.trim();
  if (!app.prefs.autoSearchLang || !trimmed || !app.dbOpen || app.typeFilter) return;
  if (app.searchMode !== 'le' || app.filteredWords.length > 0) return;
  _autoSwitchTimer = setTimeout(async () => {
    if (app.searchMode !== 'le' || app.searchQ.trim() !== trimmed || app.filteredWords.length > 0) {
      return;
    }
    try {
      const res = await adapter.searchDefinitions({
        query: trimmed,
        use_like: app.prefs.elUseLike,
        use_keywords_only: app.prefs.elUseKeywords,
        limit: 300,
        languages: app.prefs.defLangs,
      });
      if (app.searchMode === 'le' && app.searchQ.trim() === trimmed && res.length > 0) {
        app.searchMode = 'el';
        app.elQuery = trimmed;
        app.searchQ = '';
        app.elResults = res;
      }
    } catch {
      // Ignore fallback errors
    }
  }, 280) as unknown as number;
}

export async function searchDefinitionsNow(q = app.elQuery) {
  if (!q.trim() || !app.dbOpen) return;
  const seq = ++_elReqSeq;
  const langs = [...app.prefs.defLangs];
  app.elSearching = true;
  try {
    const res = await adapter.searchDefinitions({
      query: q,
      use_like: app.prefs.elUseLike,
      use_keywords_only: app.prefs.elUseKeywords,
      limit: 300,
      languages: langs,
    });
    if (seq !== _elReqSeq) return;
    app.elResults = res;
  } catch {
    // FTS may fail on syntax error — re-try with LIKE
    try {
      const res = await adapter.searchDefinitions({
        query: q,
        use_like: true,
        use_keywords_only: app.prefs.elUseKeywords,
        limit: 300,
        languages: langs,
      });
      if (seq !== _elReqSeq) return;
      app.elResults = res;
    } catch {
      if (seq !== _elReqSeq) return;
      app.elResults = [];
    }
  } finally {
    if (seq === _elReqSeq) app.elSearching = false;
  }

  // Auto-switch E→L to L→E if English returned 0 results and Loglan has matches
  const trimmed = q.trim();
  if (
    app.prefs.autoSearchLang &&
    app.searchMode === 'el' &&
    app.elQuery.trim() === trimmed &&
    app.elResults.length === 0 &&
    trimmed.length > 0
  ) {
    const leMatches = filterWordsList(trimmed, '');
    if (leMatches.length > 0) {
      app.searchMode = 'le';
      app.searchQ = trimmed;
      app.elQuery = '';
      app.elResults = [];
      app.filteredWords = leMatches;
    }
  }
}

export function pushHistory(entry: { tab: Tab; id: number }) {
  const cur = app.history[app.historyIdx];
  if (cur && cur.tab === entry.tab && cur.id === entry.id) return;
  app.history = app.history.slice(0, app.historyIdx + 1);
  app.history.push(entry);
  if (app.history.length > 100) app.history = app.history.slice(-100);
  app.historyIdx = app.history.length - 1;
}
export async function goBack() {
  if (app.historyIdx <= 0) return;
  app.historyIdx--;
  const e = app.history[app.historyIdx];
  if (e?.tab === 'words') await selectWord(e.id, false);
  if (e?.tab === 'events') await selectEvent(e.id, false);
}
export async function goForward() {
  if (app.historyIdx >= app.history.length - 1) return;
  app.historyIdx++;
  const e = app.history[app.historyIdx];
  if (e?.tab === 'words') await selectWord(e.id, false);
  if (e?.tab === 'events') await selectEvent(e.id, false);
}
export const canGoBack = () => app.historyIdx > 0;
export const canGoForward = () => app.historyIdx < app.history.length - 1;

export async function getEventWords(eventId: number): Promise<[string[], string[]]> {
  if (adapter.getEventWords) {
    return adapter.getEventWords(eventId);
  }
  if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('get_event_words', { eventId });
  }
  return [[], []];
}

export async function initPlatform() {
  try {
    app.currentPlatform = await getPlatform();
  } catch {
    app.currentPlatform = 'unknown';
  }
}

export async function checkForUpdate() {
  if (!isTauri || app.currentPlatform === 'android' || app.currentPlatform === 'ios') return;

  const log = (msg: string) => logDebug(`[UPD] ${msg}`);

  log('Starting update check...');
  log(`Platform: ${app.currentPlatform}`);

  // Call Rust debug endpoint for more verbose logging
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const rustResult: string = await invoke('debug_update_check');
    log(`Rust check: ${rustResult}`);
  } catch (e) {
    log(`Rust check error: ${String(e)}`);
  }

  try {
    const update = await checkAppUpdate();
    if (update) {
      app.updateAvailable = true;
      app.updateVersion = update.version;
      log(`Update available: ${update.version}`);
      toast(t('toast.updateAvailable', { version: update.version }), 'info');
    } else {
      log('Already up to date');
      toast(t('toast.upToDate'), 'info');
    }
  } catch (e) {
    console.error('Update check failed:', e);
    log(`ERROR: ${String(e)}`);
    const errMsg = e instanceof Error ? e.message : String(e);
    toast(t('toast.updateFailedMsg', { err: errMsg }), 'err');
  }
}

export async function installUpdate() {
  if (!isTauri) return;
  try {
    app.updateDownloading = true;
    app.updateProgress = 0;
    const update = await checkAppUpdate();
    if (!update) {
      app.updateDownloading = false;
      return;
    }
    let downloaded = 0;
    let contentLength = 0;
    await update.downloadAndInstall((event) => {
      switch (event.event) {
        case 'Started':
          contentLength = event.data.contentLength ?? 0;
          break;
        case 'Progress':
          downloaded += event.data.chunkLength ?? 0;
          if (contentLength) {
            app.updateProgress = Math.round((downloaded / contentLength) * 100);
          }
          break;
        case 'Finished':
          app.updateProgress = 100;
          break;
      }
    });
    await relaunchApp();
  } catch (e) {
    console.error('Update install failed:', e);
    toast(t('toast.updateFailed'), 'err');
    app.updateDownloading = false;
  }
}
