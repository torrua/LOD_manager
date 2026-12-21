<script lang="ts">
  import Icon from './Icon.svelte';
  import { app, saveType, deleteType, requestDelete } from '../store.svelte';
  import { t as tr } from '../i18n/index.svelte';
  let editing = $state<number | null>(null);
  let creating = $state(false);
  let initial = $state({ name: '', type_x: '', group_: '' });
  let form = $state({ name: '', type_x: '', group_: '' });

  function startEdit(id: number) {
    if (app.readonly) return;
    const t = app.types.find((x) => x.id === id);
    if (!t) return;
    const init = { name: t.name, type_x: t.type_x || '', group_: t.group_ || '' };
    initial = { ...init };
    form = { ...init };
    editing = id;
    creating = false;
  }
  function startNew() {
    if (app.readonly) return;
    const init = { name: '', type_x: '', group_: '' };
    initial = { ...init };
    form = { ...init };
    creating = true;
    editing = null;
  }
  function cancel() {
    editing = null;
    creating = false;
  }
  async function submit() {
    if (!form.name.trim()) return;
    await saveType(editing, {
      name: form.name,
      type_x: form.type_x || null,
      group_: form.group_ || null,
    });
    editing = null;
    creating = false;
  }
  // issue #7: respond to topbar + New signal
  $effect(() => {
    if (app.newSignal > 0 && app.tab === 'types') {
      startNew();
      app.newSignal = 0; // Reset signal after processing
    }
  });
</script>

<div>
  <!-- issue #7: no duplicate + New here; only topbar triggers it -->
  <div class="sec" style="margin-bottom:.5rem;margin-top:.1rem">
    <span class="sec-title">{tr('types.title', { count: app.types.length })}</span>
  </div>

  {#if creating}{@render typeForm(tr('types.newTitle'))}{/if}

  <table class="data-table types-table">
    <colgroup>
      <col class="col-type-name" />
      <col class="col-type-x" />
      <col class="col-type-group" />
      <col class="col-type-words" />
      <col class="col-acts" />
    </colgroup>
    <thead>
      <tr>
        <th class="col-type-name">{tr('types.colName')}</th>
        <th class="col-type-x">{tr('types.colAbbrev')}</th>
        <th class="col-type-group">{tr('types.colGroup')}</th>
        <th class="col-type-words" style="text-align:right">{tr('types.colWords')}</th>
        <th class="col-acts"></th>
      </tr>
    </thead>
    <tbody>
      {#each app.types as t}
        {#if editing === t.id}
          <tr>
            <td colspan="5">
              {@render typeForm(tr('types.editTitle', { name: t.name }))}
            </td>
          </tr>
        {:else}
          <tr>
            <td class="col-type-name"><span class="td-name">{t.name}</span></td>
            <td class="col-type-x"><span class="td-sub">{t.type_x || '—'}</span></td>
            <td class="col-type-group"><span class="td-sub">{t.group_ || '—'}</span></td>
            <td class="col-type-words" style="text-align:right">
              <span class="td-sub">{t.word_count}</span>
            </td>
            <td class="col-acts">
              <div class="row-acts" style:visibility={app.readonly ? 'hidden' : 'visible'}>
                <button
                  class="btn btn-ic btn-keycap btn-au"
                  tabindex={app.readonly ? -1 : undefined}
                  onclick={() => startEdit(t.id)}
                >
                  <Icon name="edit" size={16} />
                </button>
                <button
                  class="btn btn-ic btn-keycap btn-r"
                  tabindex={app.readonly ? -1 : undefined}
                  onclick={() =>
                    requestDelete({
                      title: tr('confirm.deleteTitle'),
                      message: tr('confirm.deleteTypeMsg', { name: t.name }),
                      warning:
                        t.word_count > 0
                          ? tr('confirm.deleteTypeWarn', { count: t.word_count })
                          : '',
                      onConfirm: () => deleteType(t.id),
                    })}
                >
                  <Icon name="delete" size={16} />
                </button>
              </div>
            </td>
          </tr>
        {/if}
      {/each}
    </tbody>
  </table>
</div>

{#snippet typeForm(title: string)}
  <div class="inline-form">
    <div class="if-title">{title}</div>
    <div class="form-row">
      <div class="fg">
        <label for="tp-name">{tr('types.name')}</label><input
          id="tp-name"
          class="fi"
          class:dirty={form.name !== initial.name}
          bind:value={form.name}
          placeholder="C-Prim"
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="tp-abbr">{tr('types.abbreviation')}</label><input
          id="tp-abbr"
          class="fi"
          class:dirty={form.type_x !== initial.type_x}
          bind:value={form.type_x}
          placeholder="CP"
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="tp-group">{tr('types.group')}</label><input
          id="tp-group"
          class="fi"
          class:dirty={form.group_ !== initial.group_}
          bind:value={form.group_}
          placeholder="Primitive"
          autocomplete="off"
        />
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-g btn-sm btn-keycap" onclick={submit}>{tr('common.save')}</button>
      <button class="btn btn-sm btn-keycap" onclick={cancel}>{tr('common.cancel')}</button>
    </div>
  </div>
{/snippet}

<style>
  /* .inline-form and .if-title are global classes */
  .types-table {
    table-layout: fixed;
    width: 100%;
    max-width: 100%;
  }
  .col-type-name {
    width: 30%;
  }
  .col-type-x {
    width: 24%;
  }
  .col-type-group {
    width: 24%;
  }
  .col-type-words {
    width: 68px;
    font-variant-numeric: tabular-nums;
  }
  .col-acts {
    width: 96px;
    padding-left: 12px;
    text-align: right;
    white-space: nowrap;
  }
  .row-acts {
    justify-content: flex-end;
  }
  :global(.types-table td) {
    overflow-wrap: anywhere;
    word-break: break-word;
    vertical-align: top;
  }
  @media (max-width: 640px) {
    .col-type-words {
      width: 50px;
    }
    .col-acts {
      width: 88px;
      padding-left: 8px;
    }
  }
</style>
