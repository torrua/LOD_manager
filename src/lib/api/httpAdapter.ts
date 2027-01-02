import type {
  WordListItem,
  WordDetail,
  EventItem,
  TypeItem,
  AuthorItem,
  DbStats,
  ELResult,
  ELSearchParams,
  ChangeLogItem,
  RestoreResult,
  UserProfile,
  UserAdminItem,
  UserRole,
  CreateUserPayload,
  UpdateUserPayload,
  ApiTokenItem,
  CreatedApiToken,
} from '../../types';
import type { DataAdapter, GetWordsParams } from './types';
import { getCached, setCached } from './cache';
import { buildHtmlDictionary, type ExportDefRow, type ExportWordRow } from './htmlExport';
import { parseApiError } from './problem';

interface ApiPaginated<T> {
  total: number;
  count: number;
  limit: number;
  offset: number;
  data: T[];
}

interface ApiType {
  id: number;
  type_: string;
  type_x: string;
  group: string;
  word_count?: number;
}

interface ApiAuthor {
  id: number;
  abbreviation: string;
  full_name: string | null;
  notes: string | null;
  word_count?: number;
}

interface ApiEvent {
  id: number;
  event_id: number;
  name: string;
  date: string | null;
  definition: string;
  annotation: string;
  suffix: string;
}

interface ApiDefinition {
  id: number;
  position: number;
  body: string;
  usage: string | null;
  grammar_code: string | null;
  slots: number | null;
  case_tags: string | null;
  language: string | null;
  grammar?: string | null;
}

interface ApiWordRef {
  id: number;
  name: string;
}

interface ApiWordDetailed {
  id: number;
  name: string;
  type_id: number;
  origin: string | null;
  origin_x: string | null;
  match: string | null;
  rank: string | null;
  year: number | null;
  notes: Record<string, unknown> | null;
  type?: ApiType | null;
  event_start?: ApiEvent | null;
  event_end?: ApiEvent | null;
  authors?: ApiAuthor[];
  definitions?: ApiDefinition[];
  derivatives?: ApiWordRef[];
  parents?: ApiWordRef[];
  djifoa?: ApiWordRef[];
  complexes?: ApiWordRef[];
}

interface ApiStats {
  word_count: number;
  definition_count: number;
  event_count: number;
  type_count: number;
  author_count: number;
  affix_count: number;
  spelling_count: number;
  definitions_by_language?: Record<string, number> | undefined;
  key_count?: number | undefined;
  keys_by_language?: Record<string, number> | undefined;
  settings: {
    db_version: number;
    db_release: string;
    last_word_id: number;
    date: string | null;
  } | null;
}

function mapWordDetail(w: ApiWordDetailed): WordDetail {
  let source = w.authors?.map((a) => a.abbreviation).join(', ') || '';
  let year = w.year !== null && w.year !== undefined ? String(w.year) : '';
  let rank = w.rank ?? '';
  const extraNotes: string[] = [];

  if (w.notes && typeof w.notes === 'object') {
    for (const [k, rawVal] of Object.entries(w.notes)) {
      if (rawVal === null || rawVal === undefined) continue;
      const val = String(rawVal).trim();
      if (!val) continue;
      if (k === 'author') {
        source = source ? `${source} ${val}` : val;
      } else if (k === 'year') {
        year = year ? `${year} ${val}` : val;
      } else if (k === 'rank') {
        rank = rank ? `${rank} ${val}` : val;
      } else if (k === 'notes') {
        extraNotes.push(val);
      } else {
        extraNotes.push(`${k}: ${val}`);
      }
    }
  }

  return {
    id: w.id,
    name: w.name,
    type_name: w.type?.type_ ?? null,
    type_id: w.type_id ?? w.type?.id ?? null,
    source: source || null,
    year: year || null,
    rank: rank || null,
    match_: w.match ?? null,
    origin: w.origin ?? null,
    origin_x: w.origin_x ?? null,
    notes: extraNotes.length > 0 ? extraNotes.join('; ') : null,
    event_start_name: w.event_start?.name ?? null,
    event_end_name: w.event_end?.name ?? null,
    affixes: (w.djifoa ?? []).map((d) => d.name),
    affix_refs: (w.djifoa ?? []).map((d) => ({ id: d.id, name: d.name })),
    spellings: [],
    definitions: (w.definitions ?? []).map((d) => ({
      id: d.id,
      position: d.position,
      grammar:
        d.grammar ||
        (d.slots !== null || d.grammar_code ? `${d.slots ?? ''}${d.grammar_code ?? ''}` : null),
      usage: d.usage ?? null,
      body: d.body,
      tags: d.case_tags ?? null,
      language: d.language ?? null,
    })),
    used_in: (w.complexes ?? []).map((c) => c.name),
    used_in_refs: (w.complexes ?? []).map((c) => ({ id: c.id, name: c.name })),
    parents: (w.parents ?? []).map((p) => p.name),
    parent_refs: (w.parents ?? []).map((p) => ({ id: p.id, name: p.name })),
    children: (w.derivatives ?? []).map((c) => c.name),
    child_refs: (w.derivatives ?? []).map((c) => ({ id: c.id, name: c.name })),
  };
}

function mapEvent(e: ApiEvent): EventItem {
  return {
    id: e.event_id,
    name: e.name,
    date: e.date,
    annotation: e.annotation,
    suffix: e.suffix,
    notes: e.definition,
  };
}

export function normalizeApiBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let url = trimmed;
  if (!/^https?:\/\//i.test(url)) {
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\]|10\.|192\.168\.)([:/]|$)/i.test(url);
    url = `${isLocal ? 'http' : 'https'}://${url}`;
  }
  return url.replace(/\/api\/v2$/i, '').replace(/\/+$/, '');
}

export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('lod_api_url');
    if (custom) return normalizeApiBase(custom);
  }
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  return envUrl ? normalizeApiBase(envUrl) : '';
}

export function setCustomApiBase(url: string) {
  if (typeof window !== 'undefined') {
    const normalized = normalizeApiBase(url);
    if (normalized) {
      localStorage.setItem('lod_api_url', normalized);
    } else {
      localStorage.removeItem('lod_api_url');
    }
  }
}

export function getApiToken(): string {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('lod_api_token') ?? '';
  }
  return '';
}

export function setApiToken(token: string) {
  if (typeof window !== 'undefined') {
    if (token.trim()) {
      localStorage.setItem('lod_api_token', token.trim());
    } else {
      localStorage.removeItem('lod_api_token');
    }
  }
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (typeof window !== 'undefined' && window.Telegram?.WebApp?.initData) {
    const initData = window.Telegram.WebApp.initData;
    headers['X-Telegram-Init-Data'] = initData;
    headers['Authorization'] = `tma ${initData}`;
  } else {
    const token = getApiToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  return headers;
}

export class HttpAdapter implements DataAdapter {
  private get base(): string {
    return getApiBase();
  }
  private ck(key: string): string {
    return `v2:${this.base || 'origin'}:${key}`;
  }
  onRevalidate?: ((key: string, data: unknown) => void) | undefined;
  onLog?: ((msg: string) => void) | undefined;

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.base}${path}`;
    const method = (options.method ?? 'GET').toUpperCase();
    const started = performance.now();
    const headers = {
      ...getAuthHeaders(),
      ...(options.headers as Record<string, string> | undefined),
    };

    let res: Response;
    try {
      res = await fetch(url, {
        ...options,
        headers,
      });
    } catch (e) {
      const ms = Math.round(performance.now() - started);
      this.onLog?.(`${method} ${path} -> NETWORK ERROR (${ms}ms): ${String(e)}`);
      throw e;
    }

    const ms = Math.round(performance.now() - started);
    if (!res.ok) {
      this.onLog?.(`${method} ${path} -> ${res.status} (${ms}ms)`);
      throw await parseApiError(res);
    }

    this.onLog?.(`${method} ${path} -> ${res.status} (${ms}ms)`);

    if (res.status === 204) {
      return undefined as T;
    }

    return res.json() as Promise<T>;
  }

  // ── SWR cached words list ──────────────────────────────────────────────────
  async getWords(params?: GetWordsParams): Promise<WordListItem[]> {
    const rawKey = `words_ev_${params?.eventId ?? 'all'}`;
    const cacheKey = this.ck(rawKey);

    if (!params?.q && !params?.typeFilter) {
      const cached = await getCached<WordListItem[]>(cacheKey);

      const fetchPromise = this.fetchWordsFromApi(params)
        .then(async (fresh) => {
          await setCached(cacheKey, fresh);
          if (this.onRevalidate) {
            this.onRevalidate(rawKey, fresh);
          }
          return fresh;
        })
        .catch((e) => {
          console.warn('HttpAdapter: words background fetch failed:', e);
          return cached ?? [];
        });

      if (cached && cached.length > 0) {
        return cached;
      }

      return fetchPromise;
    }

    return this.fetchWordsFromApi(params);
  }

  private async fetchWordsFromApi(params?: GetWordsParams): Promise<WordListItem[]> {
    const query = new URLSearchParams();
    if (params?.q) {
      query.set('q', params.q.includes('*') || params.q.includes('?') ? params.q : `${params.q}*`);
    }
    if (params?.typeFilter) {
      if (params.typeFilter.startsWith('__g__')) {
        query.set('group', params.typeFilter.slice(5));
      } else {
        query.set('type', params.typeFilter);
      }
    }
    if (params?.eventId !== undefined && params?.eventId !== null) {
      query.set('event_id', String(params.eventId));
    }
    const qStr = query.toString();
    const items = await this.request<WordListItem[]>(
      `/api/v2/words/summary${qStr ? `?${qStr}` : ''}`
    );
    return Array.isArray(items) ? items : [];
  }

  async getWord(id: number): Promise<WordDetail> {
    const cacheKey = this.ck(`word_${id}`);
    try {
      const raw = await this.request<ApiWordDetailed>(`/api/v2/words/${id}`);
      const detail = mapWordDetail(raw);
      await setCached(cacheKey, detail);
      return detail;
    } catch (e) {
      const cached = await getCached<WordDetail>(cacheKey);
      if (cached) return cached;
      throw e;
    }
  }

  async getEvents(): Promise<EventItem[]> {
    const cacheKey = this.ck('events_list');
    try {
      const page = await this.request<ApiPaginated<ApiEvent>>('/api/v2/events?limit=500');
      const list = (page.data ?? []).map(mapEvent);
      await setCached(cacheKey, list);
      return list;
    } catch {
      const cached = await getCached<EventItem[]>(cacheKey);
      if (cached && Array.isArray(cached)) return cached;
      return [];
    }
  }

  async getEventWords(eventId: number): Promise<[string[], string[]]> {
    try {
      const data = await this.request<{
        appeared: Array<{ name: string }>;
        deprecated: Array<{ name: string }>;
      }>(`/api/v2/events/${eventId}/words`);
      return [(data.appeared ?? []).map((w) => w.name), (data.deprecated ?? []).map((w) => w.name)];
    } catch (e) {
      console.warn(`Failed to fetch event words for event ${eventId}:`, e);
      return [[], []];
    }
  }

  async getTypes(): Promise<TypeItem[]> {
    const cacheKey = this.ck('types_list');
    try {
      const page = await this.request<ApiPaginated<ApiType>>('/api/v2/types?limit=500');
      const list: TypeItem[] = (page.data ?? []).map((t) => ({
        id: t.id,
        name: t.type_,
        type_x: t.type_x,
        group_: t.group,
        word_count: t.word_count ?? 0,
      }));
      await setCached(cacheKey, list);
      return list;
    } catch {
      const cached = await getCached<TypeItem[]>(cacheKey);
      if (cached && Array.isArray(cached)) return cached;
      return [];
    }
  }

  async getAuthors(): Promise<AuthorItem[]> {
    const cacheKey = this.ck('authors_list');
    try {
      const page = await this.request<ApiPaginated<ApiAuthor>>('/api/v2/authors?limit=500');
      const list: AuthorItem[] = (page.data ?? []).map((a) => ({
        id: a.id,
        initials: a.abbreviation,
        full_name: a.full_name,
        notes: a.notes,
        word_count: a.word_count ?? 0,
      }));
      await setCached(cacheKey, list);
      return list;
    } catch {
      const cached = await getCached<AuthorItem[]>(cacheKey);
      if (cached && Array.isArray(cached)) return cached;
      return [];
    }
  }

  async getDefinitionLanguages(): Promise<string[]> {
    const cacheKey = 'def_languages';
    try {
      const langs = await this.request<string[]>('/api/v2/languages');
      if (Array.isArray(langs)) {
        const normalized = langs
          .map((l) => String(l).trim().toLowerCase())
          .filter((l, i, arr) => l.length > 0 && arr.indexOf(l) === i)
          .sort();
        setCached(cacheKey, normalized).catch(() => {});
        return normalized;
      }
      return [];
    } catch {
      const cached = await getCached<string[]>(cacheKey);
      return Array.isArray(cached) ? cached : [];
    }
  }

  async searchDefinitions(params: ELSearchParams): Promise<ELResult[]> {
    const query = new URLSearchParams({
      query: params.query,
      use_like: String(params.use_like),
      use_keywords: String(params.use_keywords_only),
      limit: String(params.limit || 300),
    });
    if (Array.isArray(params.languages)) {
      for (const raw of params.languages) {
        const lang = raw.trim().toLowerCase();
        if (lang) query.append('language', lang);
      }
    }
    const page = await this.request<ApiPaginated<ELResult>>(`/api/v2/search?${query.toString()}`);
    return page.data ?? [];
  }

  async saveWord(id: number | null, data: object): Promise<WordDetail> {
    const method = id ? 'PATCH' : 'POST';
    const path = id ? `/api/v2/words/${id}` : '/api/v2/words';
    const saved = await this.request<{ id: number }>(path, {
      method,
      body: JSON.stringify(data),
    });
    return this.getWord(saved.id);
  }

  async deleteWord(id: number): Promise<number | void> {
    const res = await this.request<{ change_id?: number } | null>(`/api/v2/words/${id}`, {
      method: 'DELETE',
    });
    return typeof res?.change_id === 'number' ? res.change_id : undefined;
  }

  async saveDefinition(id: number | null, wordId: number, data: object): Promise<WordDetail> {
    const method = id ? 'PATCH' : 'POST';
    const path = id ? `/api/v2/definitions/${id}` : `/api/v2/words/${wordId}/definitions`;
    await this.request<unknown>(path, {
      method,
      body: JSON.stringify(data),
    });
    return this.getWord(wordId);
  }

  async deleteDefinition(
    id: number,
    wordId: number
  ): Promise<WordDetail | { word: WordDetail; change_id: number }> {
    const res = await this.request<{ change_id?: number } | null>(`/api/v2/definitions/${id}`, {
      method: 'DELETE',
    });
    const word = await this.getWord(wordId);
    if (typeof res?.change_id === 'number') {
      return { word, change_id: res.change_id };
    }
    return word;
  }

  async getDbStats(): Promise<DbStats> {
    const cacheKey = this.ck('db_stats');
    const dbPath =
      this.base || (typeof window !== 'undefined' ? window.location.origin : 'Remote API');
    try {
      const s = await this.request<ApiStats>('/api/v2/stats');
      const settings = s.settings
        ? [
            { key: 'db_version', value: String(s.settings.db_version) },
            { key: 'db_release', value: s.settings.db_release },
            { key: 'last_word_id', value: String(s.settings.last_word_id) },
            ...(s.settings.date ? [{ key: 'date', value: s.settings.date }] : []),
          ]
        : [];
      const stats: DbStats = {
        db_path: dbPath,
        word_count: s.word_count ?? 0,
        definition_count: s.definition_count ?? 0,
        event_count: s.event_count ?? 0,
        type_count: s.type_count ?? 0,
        author_count: s.author_count ?? 0,
        affix_count: s.affix_count ?? 0,
        spelling_count: s.spelling_count ?? 0,
        ...(s.definitions_by_language !== undefined
          ? { definitions_by_language: s.definitions_by_language }
          : {}),
        ...(s.key_count !== undefined ? { key_count: s.key_count } : {}),
        ...(s.keys_by_language !== undefined ? { keys_by_language: s.keys_by_language } : {}),
        settings,
      };
      await setCached(cacheKey, stats);
      return stats;
    } catch {
      const cached = await getCached<DbStats>(cacheKey);
      if (cached) return cached;
      return {
        db_path: dbPath,
        word_count: 0,
        definition_count: 0,
        event_count: 0,
        type_count: 0,
        author_count: 0,
        affix_count: 0,
        spelling_count: 0,
        settings: [],
      };
    }
  }

  async checkAdminStatus(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (!window.Telegram?.WebApp?.initData && !getApiToken()) {
      return false;
    }
    try {
      const me = await this.getCurrentUser();
      return Boolean(
        me &&
        me.is_active &&
        (Array.isArray(me.permissions)
          ? me.permissions.includes('words:write')
          : me.role === 'admin' || me.role === 'editor')
      );
    } catch {
      return false;
    }
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    if (typeof window === 'undefined') return null;
    if (!window.Telegram?.WebApp?.initData && !getApiToken()) {
      return null;
    }
    return this.request<UserProfile>('/api/v2/me');
  }

  async updateCurrentUser(patch: { display_name: string }): Promise<UserProfile> {
    return this.request<UserProfile>('/api/v2/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async getUserSettings(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>('/api/v2/me/settings');
  }

  async saveUserSettings(patch: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>('/api/v2/me/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async listUsers(params?: {
    q?: string;
    role?: UserRole | '';
    is_active?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<UserAdminItem[]> {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.role) qs.set('role', params.role);
    if (typeof params?.is_active === 'boolean') qs.set('is_active', String(params.is_active));
    qs.set('limit', String(params?.limit ?? 100));
    if (params?.offset) qs.set('offset', String(params.offset));
    const page = await this.request<ApiPaginated<UserAdminItem>>(`/api/v2/users?${qs.toString()}`);
    return page.data;
  }

  async createUser(data: CreateUserPayload): Promise<UserAdminItem> {
    return this.request<UserAdminItem>('/api/v2/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateUser(userId: number, data: UpdateUserPayload): Promise<UserAdminItem> {
    return this.request<UserAdminItem>(`/api/v2/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async listUserTokens(userId: number): Promise<ApiTokenItem[]> {
    const res = await this.request<ApiTokenItem[] | ApiPaginated<ApiTokenItem>>(
      `/api/v2/users/${userId}/tokens`
    );
    return Array.isArray(res) ? res : res.data;
  }

  async createUserToken(
    userId: number,
    data: { label: string; expires_at?: string | null }
  ): Promise<CreatedApiToken> {
    return this.request<CreatedApiToken>(`/api/v2/users/${userId}/tokens`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async revokeUserToken(userId: number, tokenId: number): Promise<void> {
    await this.request<void>(`/api/v2/users/${userId}/tokens/${tokenId}`, {
      method: 'DELETE',
    });
  }

  async saveEvent(id: number | null, data: object): Promise<EventItem> {
    const method = id ? 'PATCH' : 'POST';
    const path = id ? `/api/v2/events/${id}` : '/api/v2/events';
    const ev = await this.request<ApiEvent>(path, {
      method,
      body: JSON.stringify(data),
    });
    return mapEvent(ev);
  }

  async deleteEvent(id: number): Promise<number | void> {
    const res = await this.request<{ change_id?: number } | null>(`/api/v2/events/${id}`, {
      method: 'DELETE',
    });
    return typeof res?.change_id === 'number' ? res.change_id : undefined;
  }

  async saveType(id: number | null, data: object): Promise<TypeItem[]> {
    const method = id ? 'PATCH' : 'POST';
    const path = id ? `/api/v2/types/${id}` : '/api/v2/types';
    await this.request<ApiType>(path, {
      method,
      body: JSON.stringify(data),
    });
    return this.getTypes();
  }

  async deleteType(id: number): Promise<TypeItem[] | { types: TypeItem[]; change_id: number }> {
    const res = await this.request<{ change_id?: number } | null>(`/api/v2/types/${id}`, {
      method: 'DELETE',
    });
    const types = await this.getTypes();
    if (typeof res?.change_id === 'number') {
      return { types, change_id: res.change_id };
    }
    return types;
  }

  async saveAuthor(id: number | null, data: object): Promise<AuthorItem[]> {
    const method = id ? 'PATCH' : 'POST';
    const path = id ? `/api/v2/authors/${id}` : '/api/v2/authors';
    await this.request<ApiAuthor>(path, {
      method,
      body: JSON.stringify(data),
    });
    return this.getAuthors();
  }

  async deleteAuthor(
    id: number
  ): Promise<AuthorItem[] | { authors: AuthorItem[]; change_id: number }> {
    const res = await this.request<{ change_id?: number } | null>(`/api/v2/authors/${id}`, {
      method: 'DELETE',
    });
    const authors = await this.getAuthors();
    if (typeof res?.change_id === 'number') {
      return { authors, change_id: res.change_id };
    }
    return authors;
  }

  async listChanges(limit = 50, entityType?: string | null): Promise<ChangeLogItem[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (entityType) params.set('entity_type', entityType);
    type ApiChangeRow = Omit<ChangeLogItem, 'before_json' | 'after_json'> & {
      before: Record<string, unknown> | null;
      after: Record<string, unknown> | null;
    };
    const res = await this.request<{ items: ApiChangeRow[] }>(
      `/api/v2/changes?${params.toString()}`
    );
    return res.items.map((row) => ({
      id: row.id,
      op_id: row.op_id ?? null,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      action: row.action,
      actor: row.actor,
      actor_user_id: row.actor_user_id ?? null,
      source: row.source,
      created_at: row.created_at,
      before_json: row.before ? JSON.stringify(row.before) : null,
      after_json: row.after ? JSON.stringify(row.after) : null,
      reverted_by: row.reverted_by ?? null,
    }));
  }

  async restoreChange(changeId: number): Promise<RestoreResult> {
    return this.request<RestoreResult>(`/api/v2/changes/${changeId}/restore`, {
      method: 'POST',
    });
  }

  async ftsIsReady(): Promise<boolean> {
    return true;
  }

  async rebuildFts(): Promise<number> {
    return 0;
  }

  async compactDb(): Promise<string> {
    return '0 B (Server Managed)';
  }

  private async fetchAllPaginated<T>(
    basePath: string,
    pageSize = 500,
    concurrency = 6
  ): Promise<T[]> {
    const sep = basePath.includes('?') ? '&' : '?';
    const first = await this.request<ApiPaginated<T>>(
      `${basePath}${sep}limit=${pageSize}&offset=0`
    );
    const items: T[] = [...(first.data ?? [])];
    const total = first.total ?? items.length;
    const offsets: number[] = [];
    for (let off = items.length; off < total; off += pageSize) {
      offsets.push(off);
    }
    for (let i = 0; i < offsets.length; i += concurrency) {
      const batch = offsets.slice(i, i + concurrency);
      const pages = await Promise.all(
        batch.map((off) =>
          this.request<ApiPaginated<T>>(`${basePath}${sep}limit=${pageSize}&offset=${off}`)
        )
      );
      for (const p of pages) {
        if (p.data) items.push(...p.data);
      }
    }
    return items;
  }

  async exportHtml(eventName: string | null, language: string | null = null): Promise<string> {
    const langNorm =
      language && language.trim() && language.trim().toLowerCase() !== 'all'
        ? language.trim().toLowerCase()
        : null;
    const [types, events] = await Promise.all([
      this.getTypes(),
      eventName ? this.getEvents() : Promise.resolve([] as EventItem[]),
    ]);

    let rawWords: ApiWordDetailed[];
    let rawDefs: Array<ApiDefinition & { word_id: number }> = [];
    let hasInlineDefs = false;

    try {
      rawWords = await this.fetchAllPaginated<ApiWordDetailed>(
        '/api/v2/words?detailed=true',
        250,
        4
      );
      hasInlineDefs = rawWords.some(
        (w) => Array.isArray(w.definitions) && w.definitions.length > 0
      );
    } catch {
      rawWords = await this.fetchAllPaginated<ApiWordDetailed>('/api/v2/words');
    }

    if (!hasInlineDefs) {
      rawDefs = await this.fetchAllPaginated<ApiDefinition & { word_id: number }>(
        '/api/v2/definitions'
      );
    }

    let allowedIds: Set<number> | null = null;
    if (eventName) {
      const ev = events.find((e) => e.name === eventName);
      if (ev) {
        const filtered = await this.fetchWordsFromApi({ eventId: ev.id });
        allowedIds = new Set(filtered.map((w) => w.id));
      } else {
        allowedIds = new Set();
      }
    }

    const typeMap = new Map<number, TypeItem>();
    for (const tp of types) typeMap.set(tp.id, tp);

    const affixesMap = new Map<number, string[]>();
    const usedInMap = new Map<number, string[]>();
    const addUnique = (map: Map<number, string[]>, id: number, val: string) => {
      if (!val) return;
      const arr = map.get(id);
      if (arr) {
        if (!arr.includes(val)) arr.push(val);
      } else {
        map.set(id, [val]);
      }
    };

    const words: ExportWordRow[] = [];
    const wordIdsByName = new Map<string, number[]>();
    for (const w of rawWords) {
      if (allowedIds && !allowedIds.has(w.id)) continue;
      let source = w.authors?.map((a) => a.abbreviation).join(', ') || '';
      let year = w.year !== null && w.year !== undefined ? String(w.year) : '';
      let rank = w.rank ?? '';
      const extraNotes: string[] = [];
      if (w.notes && typeof w.notes === 'object') {
        for (const [k, rawVal] of Object.entries(w.notes)) {
          if (rawVal === null || rawVal === undefined) continue;
          const val = String(rawVal).trim();
          if (!val) continue;
          if (k === 'author') source = source ? `${source} ${val}` : val;
          else if (k === 'year') year = year ? `${year} ${val}` : val;
          else if (k === 'rank') rank = rank ? `${rank} ${val}` : val;
          else if (k === 'notes') extraNotes.push(val);
          else extraNotes.push(`${k}: ${val}`);
        }
      }

      if (w.djifoa && w.djifoa.length > 0) {
        for (const d of w.djifoa) {
          addUnique(affixesMap, w.id, d.name.replace(/-/g, ''));
        }
      }
      if (w.complexes && w.complexes.length > 0) {
        for (const c of w.complexes) {
          addUnique(usedInMap, w.id, c.name);
        }
      }

      const lname = w.name.toLowerCase();
      const idArr = wordIdsByName.get(lname);
      if (idArr) idArr.push(w.id);
      else wordIdsByName.set(lname, [w.id]);

      words.push({
        id: w.id,
        name: w.name,
        type_name: typeMap.get(w.type_id)?.name ?? null,
        source: source || null,
        year: year || null,
        rank: rank || null,
        match_: w.match ?? null,
        origin: w.origin ?? null,
        origin_x: w.origin_x ?? null,
        notes: extraNotes.length > 0 ? extraNotes.join('; ') : null,
      });
    }

    // Reconstruct affixes & used_in from origin when list endpoint omits djifoa/complexes
    const hasServerRelations = rawWords.some(
      (w) => w.djifoa !== undefined || w.complexes !== undefined
    );
    if (!hasServerRelations) {
      for (const w of rawWords) {
        if (allowedIds && !allowedIds.has(w.id)) continue;
        if (!w.origin) continue;
        const tp = typeMap.get(w.type_id);
        const isAffix =
          tp?.type_x === 'Affix' ||
          tp?.name === 'Afx' ||
          w.name.startsWith('-') ||
          w.name.endsWith('-');
        if (isAffix) {
          const parentName = w.origin.replace(/[()]/g, '').trim().toLowerCase();
          const parentIds = wordIdsByName.get(parentName);
          if (parentIds) {
            const cleanedAfx = w.name.replace(/-/g, '');
            for (const pid of parentIds) {
              addUnique(affixesMap, pid, cleanedAfx);
            }
          }
        }
        const isCpx =
          tp?.group_ === 'Cpx' ||
          tp?.name === '2-Cpx' ||
          tp?.name === '3-Cpx' ||
          tp?.name === '4-Cpx' ||
          tp?.name === 'C-Cpx';
        if (isCpx) {
          for (const part of w.origin.split('+')) {
            const parentName = part.replace(/[()]/g, '').trim().toLowerCase();
            const parentIds = wordIdsByName.get(parentName);
            if (parentIds) {
              for (const pid of parentIds) {
                addUnique(usedInMap, pid, w.name);
              }
            }
          }
        }
      }
    }

    for (const w of words) {
      const afx = affixesMap.get(w.id);
      if (afx && afx.length > 0) w.affixes = afx;
      const used = usedInMap.get(w.id);
      if (used && used.length > 0) {
        used.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
        w.used_in = used;
      }
    }

    words.sort((a, b) => {
      const la = a.name.toLowerCase();
      const lb = b.name.toLowerCase();
      if (la !== lb) return la < lb ? -1 : 1;
      return a.id - b.id;
    });

    const defsByWord = new Map<number, ExportDefRow[]>();
    const pushDef = (wordId: number, d: ApiDefinition) => {
      if (langNorm) {
        const dLang = d.language?.trim().toLowerCase() || 'en';
        if (dLang !== langNorm) return;
      }
      const grammar =
        d.grammar ||
        (d.slots !== null || d.grammar_code ? `${d.slots ?? ''}${d.grammar_code ?? ''}` : null);
      const arr = defsByWord.get(wordId);
      const row: ExportDefRow = {
        word_id: wordId,
        position: d.position,
        grammar,
        usage: d.usage ?? null,
        body: d.body,
        tags: d.case_tags ?? null,
        language: d.language ?? null,
      };
      if (arr) arr.push(row);
      else defsByWord.set(wordId, [row]);
    };

    if (hasInlineDefs) {
      for (const w of rawWords) {
        if (allowedIds && !allowedIds.has(w.id)) continue;
        if (!w.definitions) continue;
        for (const d of w.definitions) {
          pushDef(w.id, d);
        }
      }
    } else {
      for (const d of rawDefs) {
        if (allowedIds && !allowedIds.has(d.word_id)) continue;
        pushDef(d.word_id, d);
      }
    }
    for (const arr of defsByWord.values()) {
      arr.sort((a, b) => a.position - b.position);
    }

    return buildHtmlDictionary(words, defsByWord, eventName, langNorm);
  }
}
