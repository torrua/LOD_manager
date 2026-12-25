<script lang="ts">
  import { adapter } from '../api';
  import { formatApiError } from '../api/problem';
  import { app, can, toast, updateDisplayName } from '../store.svelte';
  import { t } from '../i18n/index.svelte';
  import CustomSelect from './CustomSelect.svelte';
  import type { ApiTokenItem, UserAdminItem, UserRole } from '../../types';

  let nameInput = $state('');
  let savingName = $state(false);
  let users = $state<UserAdminItem[]>([]);
  let loadingUsers = $state(false);
  let usersLoaded = $state(false);
  let newUsername = $state('');
  let newDisplayName = $state('');
  let newRole = $state<UserRole>('viewer');
  let creating = $state(false);

  // Per-user token management (lazy-loaded on click)
  let expandedTokensUserId = $state<number | null>(null);
  let tokensByUser = $state<Record<number, ApiTokenItem[]>>({});
  let tokenLabel = $state('');
  let tokenIssuing = $state(false);
  let newlyCreatedToken = $state<{ userId: number; value: string } | null>(null);

  const canManage = $derived(can('users:manage'));
  const isEnvToken = $derived(app.currentUser?.id === 0);
  const roleOptions = $derived([
    { value: 'viewer', label: t('users.role.viewer') },
    { value: 'editor', label: t('users.role.editor') },
    { value: 'admin', label: t('users.role.admin') },
  ]);

  $effect(() => {
    if (app.currentUser) {
      nameInput = app.currentUser.display_name;
    }
  });

  $effect(() => {
    if (canManage && app.userApiSupported && !usersLoaded && !loadingUsers) {
      void loadUsers();
    }
  });

  function roleLabel(role: UserRole): string {
    return t(`users.role.${role}`);
  }

  async function handleSaveName() {
    if (!nameInput.trim() || isEnvToken) return;
    savingName = true;
    try {
      await updateDisplayName(nameInput);
    } finally {
      savingName = false;
    }
  }

  async function loadUsers() {
    if (!adapter.listUsers) return;
    loadingUsers = true;
    try {
      users = await adapter.listUsers({ limit: 100 });
      usersLoaded = true;
    } catch (e) {
      toast(formatApiError(e), 'err');
    } finally {
      loadingUsers = false;
    }
  }

  async function handleCreateUser() {
    if (!adapter.createUser || !newUsername.trim() || !newDisplayName.trim()) return;
    creating = true;
    try {
      const created = await adapter.createUser({
        username: newUsername.trim(),
        display_name: newDisplayName.trim(),
        role: newRole,
        is_active: true,
      });
      users = [...users, created];
      newUsername = '';
      newDisplayName = '';
      newRole = 'viewer';
      toast(t('users.created'), 'ok');
    } catch (e) {
      toast(formatApiError(e), 'err');
    } finally {
      creating = false;
    }
  }

  async function handleRoleChange(user: UserAdminItem, role: UserRole) {
    if (!adapter.updateUser || user.role === role) return;
    try {
      const updated = await adapter.updateUser(user.id, { role });
      users = users.map((u) => (u.id === updated.id ? updated : u));
      toast(t('users.updated'), 'ok');
    } catch (e) {
      toast(formatApiError(e), 'err');
    }
  }

  async function handleToggleActive(user: UserAdminItem) {
    if (!adapter.updateUser) return;
    try {
      const updated = await adapter.updateUser(user.id, { is_active: !user.is_active });
      users = users.map((u) => (u.id === updated.id ? updated : u));
      toast(t('users.updated'), 'ok');
    } catch (e) {
      toast(formatApiError(e), 'err');
    }
  }

  async function toggleTokens(userId: number) {
    if (expandedTokensUserId === userId) {
      expandedTokensUserId = null;
      newlyCreatedToken = null;
      return;
    }
    expandedTokensUserId = userId;
    newlyCreatedToken = null;
    tokenLabel = '';
    if (!adapter.listUserTokens) return;
    try {
      const list = await adapter.listUserTokens(userId);
      tokensByUser = { ...tokensByUser, [userId]: list };
    } catch (e) {
      toast(formatApiError(e), 'err');
    }
  }

  async function handleCreateToken(userId: number) {
    if (!adapter.createUserToken || !tokenLabel.trim()) return;
    tokenIssuing = true;
    try {
      const created = await adapter.createUserToken(userId, { label: tokenLabel.trim() });
      const meta: ApiTokenItem = {
        id: created.id,
        token_prefix: created.token_prefix,
        label: created.label,
        expires_at: created.expires_at,
        revoked_at: created.revoked_at,
        created_at: created.created_at,
        last_used_at: created.last_used_at,
      };
      const prev = tokensByUser[userId] ?? [];
      tokensByUser = { ...tokensByUser, [userId]: [meta, ...prev] };
      newlyCreatedToken = { userId, value: created.token };
      tokenLabel = '';
    } catch (e) {
      toast(formatApiError(e), 'err');
    } finally {
      tokenIssuing = false;
    }
  }

  async function handleRevokeToken(userId: number, tokenId: number) {
    if (!adapter.revokeUserToken) return;
    try {
      await adapter.revokeUserToken(userId, tokenId);
      const list = (tokensByUser[userId] ?? []).map((tk) =>
        tk.id === tokenId ? { ...tk, revoked_at: tk.revoked_at ?? new Date().toISOString() } : tk
      );
      tokensByUser = { ...tokensByUser, [userId]: list };
    } catch (e) {
      toast(formatApiError(e), 'err');
    }
  }

  async function copyToken(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast(t('users.tokenCopied'), 'ok');
    } catch {
      toast(value, 'info');
    }
  }
</script>

{#if app.userApiSupported && app.currentUser}
  <div class="db-sub ru-wrap">
    <div class="sg-title">{t('users.profileTitle')}</div>
    <div class="ru-profile-meta">
      <span class="ru-username">@{app.currentUser.username}</span>
      <span class="ru-role-badge" class:is-admin={app.currentUser.role === 'admin'}>
        {roleLabel(app.currentUser.role)}
      </span>
    </div>

    {#if isEnvToken}
      <p class="td-hint">{t('users.envTokenNote')}</p>
    {:else}
      <label class="sg-label" for="ru-display-name">{t('users.displayName')}</label>
      <div class="ru-row">
        <input
          id="ru-display-name"
          type="text"
          class="ru-input"
          bind:value={nameInput}
        />
        <button
          type="button"
          class="btn btn-sm btn-keycap"
          disabled={savingName ||
            !nameInput.trim() ||
            nameInput.trim() === app.currentUser.display_name}
          onclick={() => void handleSaveName()}
        >
          {t('users.saveProfile')}
        </button>
      </div>
    {/if}

    {#if canManage}
      <div class="ru-admin">
        <div class="ru-admin-head">
          <div class="sg-title ru-admin-title">{t('users.manageTitle')}</div>
          <button
            type="button"
            class="btn btn-sm btn-keycap"
            disabled={loadingUsers}
            onclick={() => void loadUsers()}
          >
            {t('users.refresh')}
          </button>
        </div>

        <div class="ru-create">
          <input
            type="text"
            class="ru-input"
            placeholder={t('users.usernamePh')}
            bind:value={newUsername}
          />
          <input
            type="text"
            class="ru-input"
            placeholder={t('users.displayNamePh')}
            bind:value={newDisplayName}
          />
          <div class="ru-row">
            <div class="ru-select">
              <CustomSelect
                value={newRole}
                options={roleOptions}
                ariaLabel={t('users.roleLabel')}
                onChange={(val) => (newRole = val as UserRole)}
              />
            </div>
            <button
              type="button"
              class="btn btn-g btn-sm btn-keycap"
              disabled={creating || !newUsername.trim() || !newDisplayName.trim()}
              onclick={() => void handleCreateUser()}
            >
              {t('users.createBtn')}
            </button>
          </div>
        </div>

        {#if users.length === 0 && !loadingUsers}
          <p class="td-hint">{t('users.empty')}</p>
        {:else}
          <div class="ru-list">
            {#each users as u (u.id)}
              <div class="ru-item" class:is-disabled={!u.is_active}>
                <div class="ru-item-top">
                  <div class="ru-item-info">
                    <span class="ru-item-name">{u.display_name}</span>
                    <span class="ru-item-sub">
                      @{u.username}
                      {#if !u.is_active}
                        <span class="ru-off-badge">{t('users.disabledBadge')}</span>
                      {/if}
                    </span>
                  </div>
                  <div class="ru-item-acts">
                    <div class="ru-select-sm">
                      <CustomSelect
                        value={u.role}
                        options={roleOptions}
                        ariaLabel={t('users.roleLabel')}
                        onChange={(val) => void handleRoleChange(u, val as UserRole)}
                      />
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm btn-keycap"
                      onclick={() => void toggleTokens(u.id)}
                    >
                      {t('users.tokensBtn')}
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-keycap"
                      class:btn-r={u.is_active}
                      class:btn-g={!u.is_active}
                      disabled={u.id === app.currentUser?.id && u.is_active}
                      onclick={() => void handleToggleActive(u)}
                    >
                      {u.is_active ? t('users.disable') : t('users.enable')}
                    </button>
                  </div>
                </div>

                {#if expandedTokensUserId === u.id}
                  <div class="ru-tokens">
                    <div class="ru-row">
                      <input
                        type="text"
                        class="ru-input"
                        placeholder={t('users.tokenLabelPh')}
                        bind:value={tokenLabel}
                      />
                      <button
                        type="button"
                        class="btn btn-au btn-sm btn-keycap"
                        disabled={tokenIssuing || !tokenLabel.trim()}
                        onclick={() => void handleCreateToken(u.id)}
                      >
                        {t('users.tokenCreate')}
                      </button>
                    </div>

                    {#if newlyCreatedToken?.userId === u.id}
                      <div class="ru-token-once">
                        <p class="td-hint">{t('users.tokenOnceHint')}</p>
                        <div class="ru-row">
                          <code class="ru-token-val">{newlyCreatedToken.value}</code>
                          <button
                            type="button"
                            class="btn btn-sm btn-keycap"
                            onclick={() =>
                              newlyCreatedToken && void copyToken(newlyCreatedToken.value)}
                          >
                            {t('users.tokenCopy')}
                          </button>
                        </div>
                      </div>
                    {/if}

                    {#each tokensByUser[u.id] ?? [] as tk (tk.id)}
                      <div class="ru-token-item" class:is-disabled={Boolean(tk.revoked_at)}>
                        <span class="ru-token-meta">
                          <strong>{tk.label}</strong>
                          <span class="ru-username">{tk.token_prefix}…</span>
                        </span>
                        {#if tk.revoked_at}
                          <span class="ru-off-badge">{t('users.tokenRevoked')}</span>
                        {:else}
                          <button
                            type="button"
                            class="btn btn-r btn-sm btn-keycap"
                            onclick={() => void handleRevokeToken(u.id, tk.id)}
                          >
                            {t('users.tokenRevoke')}
                          </button>
                        {/if}
                      </div>
                    {:else}
                      <p class="td-hint">{t('users.tokensEmpty')}</p>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .db-sub {
    margin-top: 0.75rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--border);
  }

  .sg-title {
    font-size: var(--fs-label);
    font-weight: 700;
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 0.42rem;
  }

  .sg-label {
    font-size: var(--fs-xs);
    color: var(--text2);
    display: block;
  }

  .td-hint {
    font-size: var(--fs-xs);
    color: var(--text3);
    line-height: 1.5;
  }

  .ru-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .ru-profile-meta {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.15rem;
  }

  .ru-username {
    font-family: var(--font-mono);
    font-size: var(--fs-base);
    color: var(--text2);
  }

  .ru-role-badge,
  .ru-off-badge {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    padding: 0.1rem 0.4rem;
    border-radius: var(--r-sm);
    border: 1px solid var(--border2);
    color: var(--text2);
    background: var(--surf2);
  }

  .ru-role-badge.is-admin {
    color: var(--gold);
    border-color: var(--gold-d);
    background: var(--gold-g);
  }

  .ru-off-badge {
    margin-left: 0.35rem;
    color: var(--red);
    border-color: var(--red-d);
    background: var(--red-g);
  }

  .ru-row {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .ru-input {
    flex: 1;
    min-width: 0;
    padding: 0.3rem 0.5rem;
    font-size: var(--fs-sm);
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    border-radius: var(--r-md);
    color: var(--text);
    font-family: var(--font-mono);
    transition:
      border-color var(--tr-fast),
      box-shadow var(--tr-fast);
  }

  .ru-input::placeholder {
    color: var(--text3);
  }

  .ru-input:focus {
    outline: none;
    border-color: var(--gold);
    box-shadow: 0 0 0 2px var(--gold-g);
  }

  .ru-input:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .ru-admin {
    margin-top: 0.6rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .ru-admin-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .ru-admin-title {
    margin: 0;
  }

  .ru-create {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .ru-select {
    flex: 1;
    min-width: 0;
  }

  .ru-select-sm {
    min-width: 118px;
  }

  .ru-list {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .ru-item {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    background: var(--surf);
  }

  .ru-item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .ru-item.is-disabled,
  .ru-token-item.is-disabled {
    opacity: 0.65;
  }

  .ru-item-info {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .ru-item-name {
    font-size: var(--fs-md);
    color: var(--text);
  }

  .ru-item-sub {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--text2);
  }

  .ru-item-acts {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .ru-tokens {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding-top: 0.4rem;
    border-top: 1px dashed var(--border);
  }

  .ru-token-once {
    padding: 0.4rem;
    border: 1px solid var(--gold-d);
    border-radius: var(--r-sm);
    background: var(--surf2);
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .ru-token-val {
    flex: 1;
    min-width: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--text);
    word-break: break-all;
  }

  .ru-token-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
    font-size: var(--fs-base);
  }

  .ru-token-meta {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
</style>
