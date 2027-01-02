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
} from '../../types';
import type { DataAdapter, GetWordsParams } from './types';

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke(cmd, args);
}

export class TauriAdapter implements DataAdapter {
  async getWords(params?: GetWordsParams): Promise<WordListItem[]> {
    return tauriInvoke('get_words', {
      q: params?.q ?? '',
      typeFilter: params?.typeFilter ?? '',
      eventId: params?.eventId ?? null,
    });
  }

  async getWord(id: number): Promise<WordDetail> {
    return tauriInvoke('get_word', { id });
  }

  async getEvents(): Promise<EventItem[]> {
    return tauriInvoke('get_events');
  }

  async getTypes(): Promise<TypeItem[]> {
    return tauriInvoke('get_types');
  }

  async getAuthors(): Promise<AuthorItem[]> {
    return tauriInvoke('get_authors');
  }

  async getDefinitionLanguages(): Promise<string[]> {
    return tauriInvoke('get_definition_languages');
  }

  async searchDefinitions(params: ELSearchParams): Promise<ELResult[]> {
    return tauriInvoke('search_definitions', {
      params: params as unknown as Record<string, unknown>,
    });
  }

  async saveWord(id: number | null, data: object, actor?: string): Promise<WordDetail> {
    return tauriInvoke('save_word', { id, data, actor: actor ?? null });
  }

  async deleteWord(id: number, actor?: string): Promise<number> {
    return tauriInvoke('delete_word', { id, actor: actor ?? null });
  }

  async saveDefinition(
    id: number | null,
    wordId: number,
    data: object,
    actor?: string
  ): Promise<WordDetail> {
    return tauriInvoke('save_definition', { id, wordId, data, actor: actor ?? null });
  }

  async deleteDefinition(
    id: number,
    wordId: number,
    actor?: string
  ): Promise<{ word: WordDetail; change_id: number }> {
    return tauriInvoke('delete_definition', { id, wordId, actor: actor ?? null });
  }

  async getDbStats(): Promise<DbStats> {
    return tauriInvoke('get_db_stats');
  }

  async checkAdminStatus(): Promise<boolean> {
    return true;
  }

  async saveEvent(id: number | null, data: object, actor?: string): Promise<EventItem> {
    return tauriInvoke('save_event', { id, data, actor: actor ?? null });
  }

  async deleteEvent(id: number, actor?: string): Promise<number> {
    return tauriInvoke('delete_event', { id, actor: actor ?? null });
  }

  async saveType(id: number | null, data: object, actor?: string): Promise<TypeItem[]> {
    return tauriInvoke('save_type', { id, data, actor: actor ?? null });
  }

  async deleteType(id: number, actor?: string): Promise<{ types: TypeItem[]; change_id: number }> {
    return tauriInvoke('delete_type', { id, actor: actor ?? null });
  }

  async saveAuthor(id: number | null, data: object, actor?: string): Promise<AuthorItem[]> {
    return tauriInvoke('save_author', { id, data, actor: actor ?? null });
  }

  async deleteAuthor(
    id: number,
    actor?: string
  ): Promise<{ authors: AuthorItem[]; change_id: number }> {
    return tauriInvoke('delete_author', { id, actor: actor ?? null });
  }

  async listChanges(limit = 50, entityType?: string | null): Promise<ChangeLogItem[]> {
    return tauriInvoke('list_changes', { limit, entityType: entityType ?? null });
  }

  async restoreChange(changeId: number, actor?: string): Promise<RestoreResult> {
    return tauriInvoke('restore_change', { changeId, actor: actor ?? null });
  }

  async getEventWords(eventId: number): Promise<[string[], string[]]> {
    return tauriInvoke('get_event_words', { eventId });
  }

  async ftsIsReady(): Promise<boolean> {
    return tauriInvoke('fts_is_ready');
  }

  async rebuildFts(): Promise<number> {
    return tauriInvoke('rebuild_fts');
  }

  async compactDb(): Promise<string> {
    return tauriInvoke('compact_db');
  }

  async getCurrentUser(): Promise<UserProfile> {
    return {
      id: 0,
      username: 'local',
      display_name: 'Local Admin',
      role: 'admin',
      is_active: true,
      permissions: [
        'words:write',
        'words:delete',
        'authors:write',
        'meta:write',
        'changes:read',
        'changes:restore',
        'sync:push',
        'users:manage',
      ],
      providers: ['local'],
    };
  }
}
