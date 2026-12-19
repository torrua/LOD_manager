<script lang="ts">
  import { app, saveEvent } from '../store.svelte';
  import { t } from '../i18n/index.svelte';

  const ev = app.curEvent;
  const initial = {
    name: ev?.name ?? '',
    date: ev?.date ?? '',
    annotation: ev?.annotation ?? '',
    suffix: ev?.suffix ?? '',
    notes: ev?.notes ?? '',
  };
  const form = $state({ ...initial });
  let saving = $state(false);

  async function submit() {
    if (app.readonly || !form.name.trim() || saving) return;
    saving = true;
    try {
      await saveEvent(ev?.id ?? null, {
        name: form.name,
        date: form.date || null,
        annotation: form.annotation || null,
        suffix: form.suffix || null,
        notes: form.notes || null,
      });
    } finally {
      saving = false;
    }
  }
  function cancel() {
    app.editing = false;
    app.panel = ev ? 'event' : 'welcome';
    if (!ev) app.mobileShowList = true;
  }

  $effect(() => {
    if (app.readonly) {
      cancel();
    }
  });
</script>

<div class="ef">
  <div class="ef-title">
    {ev ? t('eventForm.editTitle', { name: ev.name }) : t('eventForm.newTitle')}
  </div>

  <div class="form-row c2">
    <div class="fg">
      <label for="ef-name">{t('eventForm.name')}</label>
      <input
        id="ef-name"
        class="fi"
        class:dirty={form.name !== initial.name}
        bind:value={form.name}
        placeholder={t('eventForm.namePh')}
        autocomplete="off"
      />
    </div>
    <div class="fg">
      <label for="ef-date">{t('eventForm.date')}</label>
      <input
        id="ef-date"
        class="fi"
        class:dirty={form.date !== initial.date}
        bind:value={form.date}
        placeholder="1/15/2016"
        autocomplete="off"
      />
    </div>
  </div>
  <div class="form-row c2">
    <div class="fg">
      <label for="ef-ann">{t('eventForm.annotation')}</label>
      <input
        id="ef-ann"
        class="fi"
        class:dirty={form.annotation !== initial.annotation}
        bind:value={form.annotation}
        placeholder="RDC"
        autocomplete="off"
      />
    </div>
    <div class="fg">
      <label for="ef-suffix">{t('eventForm.suffix')}</label>
      <input
        id="ef-suffix"
        class="fi"
        class:dirty={form.suffix !== initial.suffix}
        bind:value={form.suffix}
        autocomplete="off"
      />
    </div>
  </div>
  <div class="fg" style="margin-bottom:.5rem">
    <label for="ef-notes">{t('eventForm.notes')}</label>
    <textarea
      id="ef-notes"
      class="fta"
      class:dirty={form.notes !== initial.notes}
      bind:value={form.notes}
      rows="4"></textarea>
  </div>

  <div class="form-actions">
    <button class="btn btn-g btn-keycap" onclick={submit} disabled={saving}>
      {saving ? t('wordForm.saving') : ev ? t('wordForm.saveChanges') : t('eventForm.createEvent')}
    </button>
    <button class="btn btn-keycap" onclick={cancel}>{t('common.cancel')}</button>
  </div>
</div>

<style>
  .ef {
    max-width: 480px;
  }
  .ef-title {
    font-size: var(--fs-md);
    font-weight: 700;
    color: var(--text);
    margin-bottom: 0.85rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid var(--border);
  }
  .form-row {
    display: grid;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  .form-row.c2 {
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  }
</style>
