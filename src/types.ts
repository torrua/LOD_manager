export interface WordListItem {
  id: number;
  name: string;
  type_name: string | null;
  def_count: number;
}
export interface Definition {
  id: number;
  position: number;
  grammar: string | null;
  usage: string | null;
  body: string;
  tags: string | null;
  language?: string | null;
}
export interface WordRef {
  id: number;
  name: string;
}
export interface WordDetail {
  id: number;
  name: string;
  type_name: string | null;
  type_id: number | null;
  source: string | null;
  year: string | null;
  rank: string | null;
  match_: string | null;
  origin: string | null;
  origin_x: string | null;
  notes: string | null;
  event_start_name: string | null;
  event_end_name: string | null;
  affixes: string[];
  affix_refs?: WordRef[];
  spellings: string[];
  definitions: Definition[];
  used_in: string[];
  used_in_refs?: WordRef[];
  parents: string[];
  parent_refs?: WordRef[];
  children: string[];
  child_refs?: WordRef[];
}
export interface EventItem {
  id: number;
  name: string;
  date: string | null;
  annotation: string | null;
  suffix: string | null;
  notes: string | null;
}
export interface TypeItem {
  id: number;
  name: string;
  type_x: string | null;
  group_: string | null;
  word_count: number;
}
export interface AuthorItem {
  id: number;
  initials: string;
  full_name: string | null;
  notes: string | null;
  word_count: number;
}
export interface ImportResult {
  words: number;
  definitions: number;
  events: number;
  types: number;
  authors: number;
  settings: number;
  errors: number;
  skipped_rows: number;
  messages: string[];
}
export interface SettingItem {
  key: string;
  value: string;
}
export interface DbStats {
  db_path: string;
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
  settings: SettingItem[];
}
export interface AppInfo {
  db_path: string;
  word_count: number;
  definition_count: number;
}
export type Tab = 'words' | 'events' | 'types' | 'authors';

export interface ELResult {
  word_id: number;
  word_name: string;
  type_name: string | null;
  grammar: string | null;
  language?: string;
  snippet: string;
  match_count: number;
}

export interface ELSearchParams {
  query: string;
  use_like: boolean;
  /** When true, search only within «keyword» markers in definitions. */
  use_keywords_only: boolean;
  limit: number;
  /** Optional normalized language codes to filter by; empty/omitted searches all languages. */
  languages?: string[];
}

export type SearchMode = 'le' | 'el';

export type ChangeEntityType = 'word' | 'definition' | 'event' | 'type' | 'author';

export interface ChangeLogItem {
  id: number;
  op_id: string | null;
  entity_type: ChangeEntityType;
  entity_id: number;
  action: 'create' | 'update' | 'delete' | 'restore';
  actor: string;
  actor_user_id?: number | null;
  source: string;
  created_at: string;
  before_json: string | null;
  after_json: string | null;
  reverted_by: number | null;
}

export interface RestoreResult {
  entity_type: ChangeEntityType;
  entity_id: number;
  word_id: number | null;
  restore_change_id: number;
}

export interface PendingDelete {
  title: string;
  message: string;
  warning?: string;
  onConfirm: () => Promise<void> | void;
}

export type UserRole = 'viewer' | 'editor' | 'admin';

export type UserPermission =
  | 'words:write'
  | 'words:delete'
  | 'authors:write'
  | 'meta:write'
  | 'changes:read'
  | 'changes:restore'
  | 'sync:push'
  | 'users:manage';

export interface UserProfile {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  permissions?: UserPermission[];
  providers?: string[];
  settings?: Record<string, unknown>;
  created_at?: string | null;
  last_seen_at?: string | null;
}

export interface UserAdminItem {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  providers: string[];
  created_at: string;
  last_seen_at: string | null;
}

export interface CreateUserPayload {
  username: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
}

export interface UpdateUserPayload {
  display_name?: string;
  role?: UserRole;
  is_active?: boolean;
}

export interface ApiTokenItem {
  id: number;
  token_prefix: string;
  label: string;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  last_used_at: string | null;
}

export interface CreatedApiToken extends ApiTokenItem {
  token: string;
}
