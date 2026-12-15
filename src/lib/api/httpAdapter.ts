import type {
  WordListItem,
  WordDetail,
  EventItem,
  TypeItem,
  AuthorItem,
  DbStats,
  ELResult,
  ELSearchParams,
} from '../../types';
import type { DataAdapter, GetWordsParams } from './types';
import { getCached, setCached } from './cache';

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
}

interface ApiAuthor {
  id: number;
  abbreviation: string;
  full_name: string | null;
  notes: string | null;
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

interface ApiSetting {
  id: number;
  date: string;
  db_version: number;
  last_word_id: number;
  db_release: string;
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
    parents: (w.parents ?? []).map((p) => p.name),
    children: (w.derivatives ?? []).map((c) => c.name),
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

export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('lod_api_url');
    if (custom) return custom.replace(/\/+$/, '');
  }
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  return envUrl ? envUrl.replace(/\/+$/, '') : '';
}

export function setCustomApiBase(url: string) {
  if (typeof window !== 'undefined') {
    if (url.trim()) {
      localStorage.setItem('lod_api_url', url.trim().replace(/\/+$/, ''));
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

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.base}${path}`;
    const headers = {
      ...getAuthHeaders(),
      ...(options.headers as Record<string, string> | undefined),
    };

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let errText = `HTTP error ${res.status}`;
      try {
        const errJson = (await res.json()) as { detail?: string; error?: string };
        if (errJson.detail) errText = errJson.detail;
        else if (errJson.error) errText = errJson.error;
      } catch {
        try {
          const t = await res.text();
          if (t) errText = t;
        } catch {
          // Keep default error text
        }
      }
      throw new Error(errText);
    }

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
    const baseQuery = new URLSearchParams({ detailed: 'true', limit: '500' });
    if (params?.q) {
      baseQuery.set(
        'name',
        params.q.includes('*') || params.q.includes('?') ? params.q : `${params.q}*`
      );
    }
    if (params?.typeFilter) {
      if (params.typeFilter.startsWith('__g__')) {
        baseQuery.set('group', params.typeFilter.slice(5));
      } else {
        baseQuery.set('type', params.typeFilter);
      }
    }
    if (params?.eventId !== undefined && params?.eventId !== null) {
      baseQuery.set('event_id', String(params.eventId));
    }

    const allItems: WordListItem[] = [];
    let offset = 0;
    while (true) {
      baseQuery.set('offset', String(offset));
      const page = await this.request<ApiPaginated<ApiWordDetailed>>(
        `/api/v2/words?${baseQuery.toString()}`
      );
      const batch = page.data ?? [];
      for (const w of batch) {
        allItems.push({
          id: w.id,
          name: w.name,
          type_name: w.type?.type_ ?? null,
          def_count: w.definitions?.length ?? 0,
        });
      }
      offset += batch.length;
      if (batch.length === 0 || offset >= page.total) break;
    }
    return allItems;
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
        word_count: 0,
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
        word_count: 0,
      }));
      await setCached(cacheKey, list);
      return list;
    } catch {
      const cached = await getCached<AuthorItem[]>(cacheKey);
      if (cached && Array.isArray(cached)) return cached;
      return [];
    }
  }

  async searchEnglish(params: ELSearchParams): Promise<ELResult[]> {
    const query = new URLSearchParams({
      query: params.query,
      use_like: String(params.use_like),
      use_keywords: String(params.use_keywords_only),
      limit: String(params.limit || 300),
    });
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

  async deleteWord(id: number): Promise<void> {
    await this.request<void>(`/api/v2/words/${id}`, {
      method: 'DELETE',
    });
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

  async deleteDefinition(id: number, wordId: number): Promise<WordDetail> {
    await this.request<void>(`/api/v2/definitions/${id}`, {
      method: 'DELETE',
    });
    return this.getWord(wordId);
  }

  async getDbStats(): Promise<DbStats> {
    const cacheKey = this.ck('db_stats');
    try {
      const [words, defs, events, types, authors, settings] = await Promise.all([
        this.request<ApiPaginated<unknown>>('/api/v2/words?limit=1'),
        this.request<ApiPaginated<unknown>>('/api/v2/definitions?limit=1'),
        this.request<ApiPaginated<unknown>>('/api/v2/events?limit=1'),
        this.request<ApiPaginated<unknown>>('/api/v2/types?limit=1'),
        this.request<ApiPaginated<unknown>>('/api/v2/authors?limit=1'),
        this.request<ApiPaginated<ApiSetting>>('/api/v2/settings?limit=10'),
      ]);
      const latest = settings.data?.[0];
      const stats: DbStats = {
        db_path:
          this.base || (typeof window !== 'undefined' ? window.location.origin : 'Remote API'),
        word_count: words.total ?? 0,
        definition_count: defs.total ?? 0,
        event_count: events.total ?? 0,
        type_count: types.total ?? 0,
        author_count: authors.total ?? 0,
        affix_count: 0,
        spelling_count: 0,
        settings: latest
          ? [
              { key: 'db_version', value: String(latest.db_version) },
              { key: 'db_release', value: latest.db_release },
              { key: 'last_word_id', value: String(latest.last_word_id) },
            ]
          : [],
      };
      await setCached(cacheKey, stats);
      return stats;
    } catch {
      const cached = await getCached<DbStats>(cacheKey);
      if (cached) return cached;
      return {
        db_path:
          this.base || (typeof window !== 'undefined' ? window.location.origin : 'Remote API'),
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
    return Boolean(window.Telegram?.WebApp?.initData || getApiToken());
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

  async deleteEvent(id: number): Promise<void> {
    await this.request<void>(`/api/v2/events/${id}`, {
      method: 'DELETE',
    });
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

  async deleteType(id: number): Promise<TypeItem[]> {
    await this.request<void>(`/api/v2/types/${id}`, {
      method: 'DELETE',
    });
    return this.getTypes();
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

  async deleteAuthor(id: number): Promise<AuthorItem[]> {
    await this.request<void>(`/api/v2/authors/${id}`, {
      method: 'DELETE',
    });
    return this.getAuthors();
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
}
