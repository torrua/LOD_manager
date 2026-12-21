<script lang="ts">
  import Icon from './Icon.svelte';
  import CustomSelect from './CustomSelect.svelte';
  import { app, saveWord } from '../store.svelte';
  import { t as tr } from '../i18n/index.svelte';

  const typeOptions = $derived([
    { value: '', label: tr('wordForm.none') },
    ...app.types.map((tp) => ({ value: tp.name, label: tp.name })),
  ]);
  const eventOptions = $derived([
    { value: '', label: tr('wordForm.none') },
    ...app.events.map((e) => ({ value: e.name, label: e.name })),
  ]);

  const w = app.curWord;
  const initial = {
    name: w?.name ?? '',
    type_name: w?.type_name ?? '',
    source: w?.source ?? '',
    year: w?.year ?? '',
    rank: w?.rank ?? '',
    match_: w?.match_ ?? '',
    origin: w?.origin ?? '',
    origin_x: w?.origin_x ?? '',
    notes: w?.notes ?? '',
    event_start: w?.event_start_name ?? '',
    event_end: w?.event_end_name ?? '',
    affixes: [...(w?.affixes ?? [])],
    spellings: [...(w?.spellings ?? [])],
  };
  const form = $state({
    ...initial,
    affixes: [...initial.affixes],
    spellings: [...initial.spellings],
  });
  const sameList = (a: string[], b: string[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);
  let newAffix = $state('');
  let newSpell = $state('');
  let saving = $state(false);
  let errors = $state<Record<string, string>>({});

  function validate() {
    errors = {};
    if (!form.name.trim()) errors.name = tr('wordForm.required');
    return Object.keys(errors).length === 0;
  }

  async function submit() {
    if (app.readonly || !validate() || saving) return;
    saving = true;
    try {
      await saveWord(w?.id ?? null, {
        ...form,
        type_name: form.type_name || null,
        source: form.source || null,
        year: form.year || null,
        rank: form.rank || null,
        match_: form.match_ || null,
        origin: form.origin || null,
        origin_x: form.origin_x || null,
        notes: form.notes || null,
        event_start: form.event_start || null,
        event_end: form.event_end || null,
      });
    } finally {
      saving = false;
    }
  }

  function cancel() {
    app.editing = false;
    app.panel = w ? 'word' : 'welcome';
    if (!w) app.mobileShowList = true;
  }

  $effect(() => {
    if (app.readonly) {
      cancel();
    }
  });

  function addAffix() {
    const a = newAffix.trim().toLowerCase();
    if (a && !form.affixes.includes(a)) form.affixes = [...form.affixes, a];
    newAffix = '';
  }
  function removeAffix(a: string) {
    form.affixes = form.affixes.filter((x) => x !== a);
  }
  function affixKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addAffix();
    }
  }

  function addSpell() {
    const s = newSpell.trim();
    if (s && !form.spellings.includes(s)) form.spellings = [...form.spellings, s];
    newSpell = '';
  }
  function removeSpell(s: string) {
    form.spellings = form.spellings.filter((x) => x !== s);
  }
  function spellKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSpell();
    }
  }
</script>

<div class="wf">
  <div class="wf-title">
    {w ? tr('wordForm.editTitle', { name: w.name }) : tr('wordForm.newTitle')}
  </div>

  <!-- Row 1: word name + type -->
  <div class="form-row fr-2">
    <div class="fg">
      <label for="wf-name">{tr('wordForm.word')}</label>
      <input
        id="wf-name"
        class="fi"
        class:dirty={form.name !== initial.name}
        class:err={errors.name}
        bind:value={form.name}
        placeholder={tr('wordForm.wordPh')}
        autocomplete="off"
      />
      {#if errors.name}<span class="errtxt">{errors.name}</span>{/if}
    </div>
    <div class="fg">
      <label for="wf-type">{tr('wordForm.type')}</label>
      <CustomSelect
        id="wf-type"
        value={form.type_name}
        options={typeOptions}
        dirty={form.type_name !== initial.type_name}
        ariaLabel={tr('wordForm.type')}
        onChange={(v) => (form.type_name = v)}
      />
    </div>
  </div>

  <!-- Row 2: source / year / rank / match -->
  <div class="form-row fr-4">
    <div class="fg">
      <label for="wf-source">{tr('wordForm.source')}</label>
      <input
        id="wf-source"
        class="fi"
        class:dirty={form.source !== initial.source}
        bind:value={form.source}
        placeholder={tr('wordForm.sourcePh')}
        autocomplete="off"
      />
    </div>
    <div class="fg">
      <label for="wf-year">{tr('wordForm.year')}</label>
      <input
        id="wf-year"
        class="fi"
        class:dirty={form.year !== initial.year}
        bind:value={form.year}
        placeholder="'75"
        autocomplete="off"
      />
    </div>
    <div class="fg">
      <label for="wf-rank">{tr('wordForm.rank')}</label>
      <input
        id="wf-rank"
        class="fi"
        class:dirty={form.rank !== initial.rank}
        bind:value={form.rank}
        placeholder="1.0"
        autocomplete="off"
      />
    </div>
    <div class="fg">
      <label for="wf-match">{tr('wordForm.match')}</label>
      <input
        id="wf-match"
        class="fi"
        class:dirty={form.match_ !== initial.match_}
        bind:value={form.match_}
        placeholder="49%"
        autocomplete="off"
      />
    </div>
  </div>

  <!-- Row 3: event start + event end -->
  <div class="form-row fr-2">
    <div class="fg">
      <label for="wf-evstart">{tr('wordForm.eventStart')}</label>
      <CustomSelect
        id="wf-evstart"
        value={form.event_start}
        options={eventOptions}
        dirty={form.event_start !== initial.event_start}
        ariaLabel={tr('wordForm.eventStart')}
        onChange={(v) => (form.event_start = v)}
      />
    </div>
    <div class="fg">
      <label for="wf-evend">{tr('wordForm.eventEnd')}</label>
      <CustomSelect
        id="wf-evend"
        value={form.event_end}
        options={eventOptions}
        dirty={form.event_end !== initial.event_end}
        ariaLabel={tr('wordForm.eventEnd')}
        onChange={(v) => (form.event_end = v)}
      />
    </div>
  </div>

  <!-- Row 4: origin -->
  <div class="form-row fr-origin">
    <div class="fg" style="flex:3">
      <label for="wf-origin">{tr('wordForm.origin')}</label>
      <input
        id="wf-origin"
        class="fi"
        class:dirty={form.origin !== initial.origin}
        bind:value={form.origin}
        placeholder="3/4E clear | 4/5J kirei…"
        autocomplete="off"
      />
    </div>
    <div class="fg" style="flex:2">
      <label for="wf-originx">{tr('wordForm.originX')}</label>
      <input
        id="wf-originx"
        class="fi"
        class:dirty={form.origin_x !== initial.origin_x}
        bind:value={form.origin_x}
        autocomplete="off"
      />
    </div>
  </div>

  <!-- Row 5: affixes + spellings side by side -->
  <div class="form-row fr-2" style="align-items:start">
    <!-- Affixes -->
    <div class="fg">
      <label for="wf-affix-inp">{tr('wordForm.affixes')}</label>
      <div class="tag-field" class:dirty={!sameList(form.affixes, initial.affixes)}>
        {#each form.affixes as a}
          <span class="badge bd-afx">
            {a}
            <button class="tag-rm" onclick={() => removeAffix(a)}>
              <Icon name="close" size={14} />
            </button>
          </span>
        {/each}
        <input
          id="wf-affix-inp"
          class="fi tag-inp"
          bind:value={newAffix}
          placeholder={tr('wordForm.addPh')}
          autocomplete="off"
          onkeydown={affixKeydown}
        />
        <button class="btn btn-add" onclick={addAffix} title={tr('wordForm.addAffixTitle')}>
          +
        </button>
      </div>
    </div>
    <!-- Spellings -->
    <div class="fg">
      <label for="wf-spell-inp">{tr('wordForm.spellings')}</label>
      <div class="tag-field" class:dirty={!sameList(form.spellings, initial.spellings)}>
        {#each form.spellings as s}
          <span class="badge bd-spell">
            {s}
            <button class="tag-rm" onclick={() => removeSpell(s)}>
              <Icon name="close" size={14} />
            </button>
          </span>
        {/each}
        <input
          id="wf-spell-inp"
          class="fi tag-inp"
          bind:value={newSpell}
          placeholder={tr('wordForm.addPh')}
          autocomplete="off"
          onkeydown={spellKeydown}
        />
        <button class="btn btn-add" onclick={addSpell} title={tr('wordForm.addSpellingTitle')}>
          +
        </button>
      </div>
    </div>
  </div>

  <!-- Notes -->
  <div class="fg" style="margin-bottom:.5rem">
    <label for="wf-notes">{tr('wordForm.notes')}</label>
    <textarea
      id="wf-notes"
      class="fta"
      class:dirty={form.notes !== initial.notes}
      bind:value={form.notes}
      rows="3"></textarea>
  </div>

  <div class="form-actions">
    <button class="btn btn-g btn-keycap" onclick={submit} disabled={saving}>
      {saving ? tr('wordForm.saving') : w ? tr('wordForm.saveChanges') : tr('wordForm.createWord')}
    </button>
    <button class="btn btn-keycap" onclick={cancel}>{tr('common.cancel')}</button>
  </div>
</div>

<style>
  .wf {
    max-width: 640px;
  }
  .wf-title {
    font-size: var(--fs-md);
    font-weight: 700;
    color: var(--text);
    margin-bottom: 0.85rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid var(--border);
  }

  /* form-row variants */
  .fr-2 {
    grid-template-columns: 1fr 1fr;
  }
  .fr-4 {
    grid-template-columns: repeat(4, 1fr);
  }
  .fr-origin {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.44rem;
  }

  /* error */
  .fi.err {
    border-color: var(--red-d);
  }
  .errtxt {
    font-size: var(--fs-label);
    color: var(--red);
    margin-top: 0.1rem;
  }

  /* Tag field: wraps chips + input + button */
  .tag-field {
    display: flex;
    flex-wrap: wrap;
    gap: 0.22rem;
    align-items: center;
    min-height: 2.1rem; /* same height as .fi / CustomSelect */
    padding: 0.25rem 0.35rem 0.25rem 0.55rem;
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    border-radius: var(--r-lg);
    transition: border-color 140ms;
  }
  .tag-field.dirty {
    border-color: var(--gold-d);
  }
  .tag-field:focus-within {
    border-color: var(--gold);
  }

  .tag-inp {
    flex: 1;
    min-width: 40px;
    height: 20px;
    background: transparent;
    border: none;
    outline: none;
    font-family: inherit;
    font-size: var(--fs-xs);
    color: var(--text);
    padding: 0;
  }
  .tag-inp::placeholder {
    color: var(--text3);
  }

  /* + button inside tag field — same visual weight as .btn-sm but square */
  .btn-add {
    width: 20px;
    height: 20px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--fs-base);
    font-weight: 700;
    line-height: 1;
    border-radius: var(--r-sm);
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text3);
    cursor: pointer;
    font-family: inherit;
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast);
    flex-shrink: 0;
  }
  .btn-add:hover {
    background: var(--green-g);
    border-color: var(--green-d);
    color: var(--green);
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.1rem;
    font-size: var(--fs-label);
    padding: 2px 5px;
    border-radius: var(--r-sm);
    line-height: 1.4;
  }
  .bd-afx {
    background: var(--green-g);
    color: var(--green);
    border: 1px solid var(--green-d);
  }
  .bd-spell {
    background: var(--blue-g);
    color: var(--blue);
    border: 1px solid var(--blue-d);
  }
  .tag-rm {
    background: none;
    border: none;
    color: currentColor;
    cursor: pointer;
    padding: 0;
    font-size: var(--fs-sm);
    opacity: 0.6;
    line-height: 1;
  }
  .tag-rm:hover {
    opacity: 1;
  }

  /* responsive: stack 4-col to 2-col on narrow */
  @media (max-width: 520px) {
    .fr-4 {
      grid-template-columns: 1fr 1fr;
    }
    .fr-2 {
      grid-template-columns: 1fr;
    }
    .fr-origin {
      flex-direction: column;
    }
  }
</style>
