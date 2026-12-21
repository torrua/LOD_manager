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
} from '../../types';

export interface GetWordsParams {
  q?: string;
  typeFilter?: string;
  eventId?: number | null;
}

export interface DataAdapter {
  getWords(params?: GetWordsParams): Promise<WordListItem[]>;
  getWord(id: number): Promise<WordDetail>;
  getEvents(): Promise<EventItem[]>;
  getTypes(): Promise<TypeItem[]>;
  getAuthors(): Promise<AuthorItem[]>;
  searchEnglish(params: ELSearchParams): Promise<ELResult[]>;
  saveWord(id: number | null, data: object, actor?: string): Promise<WordDetail>;
  deleteWord(id: number, actor?: string): Promise<number | void>;
  saveDefinition(
    id: number | null,
    wordId: number,
    data: object,
    actor?: string
  ): Promise<WordDetail>;
  deleteDefinition(
    id: number,
    wordId: number,
    actor?: string
  ): Promise<WordDetail | { word: WordDetail; change_id: number }>;
  getDbStats(): Promise<DbStats>;

  // Extended operations supported natively in Tauri and mapped/stubbed in HTTP
  checkAdminStatus?(): Promise<boolean>;
  saveEvent?(id: number | null, data: object, actor?: string): Promise<EventItem>;
  deleteEvent?(id: number, actor?: string): Promise<number | void>;
  saveType?(id: number | null, data: object, actor?: string): Promise<TypeItem[]>;
  deleteType?(
    id: number,
    actor?: string
  ): Promise<TypeItem[] | { types: TypeItem[]; change_id: number }>;
  saveAuthor?(id: number | null, data: object, actor?: string): Promise<AuthorItem[]>;
  deleteAuthor?(
    id: number,
    actor?: string
  ): Promise<AuthorItem[] | { authors: AuthorItem[]; change_id: number }>;
  getEventWords?(eventId: number): Promise<[string[], string[]]>;
  ftsIsReady?(): Promise<boolean>;
  rebuildFts?(): Promise<number>;
  compactDb?(): Promise<string>;
  listChanges?(limit?: number, entityType?: string | null): Promise<ChangeLogItem[]>;
  restoreChange?(changeId: number, actor?: string): Promise<RestoreResult>;
  onRevalidate?: ((key: string, data: unknown) => void) | undefined;
}
