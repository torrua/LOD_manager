<!-- eslint-disable svelte/no-at-html-tags -->
<script lang="ts">
  import {
    app,
    deleteWord,
    saveDef,
    deleteDef,
    selectWordByName,
    selectAffixByName,
  } from '../store.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../i18n/index.svelte';
  import type { TranslationKey } from '../i18n/index.svelte';

  // ── Tooltip lookup tables ─────────────────────────────────────────────────────
  const GRAMMAR_KEYS = new Set([
    'n',
    'a',
    'av',
    'v',
    'va',
    'c',
    'p',
    'pp',
    'i',
    'h',
    'l',
    'ms',
    'na',
    'op',
    'ph',
    'pm',
    'voc',
    'af',
    'art',
  ]);
  function grammarTip(code: string): string {
    const m = code.match(/^(\d+)(.+)$/);
    if (m) {
      const num = m[1] ?? '';
      const base = m[2] ?? code;
      const name = GRAMMAR_KEYS.has(base) ? t(`tip.grammar.${base}` as TranslationKey) : base;
      return t('tip.grammar.places', { num, name: name.toLowerCase() });
    }
    return GRAMMAR_KEYS.has(code) ? t(`tip.grammar.${code}` as TranslationKey) : code;
  }
  const TAG_KEYS = new Set(['B', 'C', 'D', 'F', 'G', 'J', 'K', 'N', 'P', 'S', 'V']);
  function tagsTip(tagStr: string): string {
    return (
      tagStr
        // square brackets aren't allowed inside tag strings
        .replace(/\[|\]/g, '')
        .split('')
        .filter((c) => /[A-Z]/.test(c))
        .map((c) => (TAG_KEYS.has(c) ? t(`tip.tag.${c}` as TranslationKey) : c))
        .join('\n')
    );
  }
  const USAGE_KEYS = new Set([
    'le',
    'lo',
    'la',
    'lio',
    'nu',
    'fu',
    'ju',
    'po',
    'pu',
    'zo',
    'lopo',
    'lepo',
    'lopu',
    'lepu',
  ]);
  function usageTip(u: string | null | undefined): string | null {
    if (!u) return null;
    const key = u
      .replace(/[\s—%-].*$/, '')
      .trim()
      .toLowerCase();
    return USAGE_KEYS.has(key) ? t(`tip.usage.${key}` as TranslationKey) : null;
  }

  import { renderBody } from '../text';
  import type { WordDetail, Definition } from '../../types';

  const { word, loading = false }: { word: WordDetail; loading?: boolean } = $props();

  let editingDef = $state<number | null>(null);
  let newDef = $state(false);
  let defInitial = $state({ grammar: '', usage: '', body: '', tags: '', language: 'en' });
  let defForm = $state({ grammar: '', usage: '', body: '', tags: '', language: 'en' });
  let confirmDel = $state(false);
  let usedInOpen = $state(true);
  let parentsOpen = $state(true);
  let childrenOpen = $state(true);
  let activeTooltip = $state<{ content: string; x: number; y: number } | null>(null);

  function handleTooltipClick(e: MouseEvent | KeyboardEvent, content: string) {
    if (app.currentPlatform === 'android' && app.prefs.showTooltips) {
      e.preventDefault();
      e.stopPropagation();
      const target = e.target as HTMLElement;
      const rect = target.getBoundingClientRect();
      // Estimate tooltip width ~180px, clamp so it never clips left/right edge
      const TW = 180;
      const margin = 8;
      const rawX = rect.left + rect.width / 2;
      const clampedX = Math.max(
        TW / 2 + margin,
        Math.min(window.innerWidth - TW / 2 - margin, rawX)
      );
      // If tooltip would go above screen, flip to below element
      const rawY = rect.top - 10;
      const clampedY = rawY < 60 ? rect.bottom + 10 : rawY;
      activeTooltip = {
        content,
        x: clampedX,
        y: clampedY,
      };
    }
  }

  function closeTooltip() {
    activeTooltip = null;
  }

  function startEditDef(d: Definition) {
    if (app.readonly) return;
    editingDef = d.id;
    newDef = false;
    const init = {
      grammar: d.grammar || '',
      usage: d.usage || '',
      body: d.body,
      tags: d.tags || '',
      language: d.language || 'en',
    };
    defInitial = { ...init };
    defForm = { ...init };
  }
  function startNewDef() {
    if (app.readonly) return;
    newDef = true;
    editingDef = null;
    const init = { grammar: '', usage: '', body: '', tags: '', language: 'en' };
    defInitial = { ...init };
    defForm = { ...init };
  }
  function cancelDef() {
    editingDef = null;
    newDef = false;
  }
  async function submitDef() {
    if (!defForm.body.trim()) return;
    await saveDef(editingDef, word.id, {
      grammar: defForm.grammar || null,
      usage: defForm.usage || null,
      body: defForm.body,
      tags: defForm.tags || null,
      language: defForm.language.trim() || null,
    });
    editingDef = null;
    newDef = false;
  }

  function handleXref(e: Event) {
    const t = e.target as HTMLElement;
    if (t.classList.contains('xref') && t.dataset.word) {
      selectWordByName(t.dataset.word);
    }
  }
  function clickAffix(a: string) {
    selectAffixByName(a);
  }

  // Build visible meta chips once per word change.
  const visibleMeta = $derived(
    [
      { key: 'type', label: t('word.meta.type'), val: word.type_name },
      { key: 'source', label: t('word.meta.source'), val: word.source },
      { key: 'year', label: t('word.meta.year'), val: word.year },
      { key: 'rank', label: t('word.meta.rank'), val: word.rank },
      { key: 'match', label: t('word.meta.match'), val: word.match_ },
      { key: 'event', label: t('word.meta.event'), val: word.event_start_name },
      { key: 'until', label: t('word.meta.until'), val: word.event_end_name },
    ].filter((f) => app.prefs.visibleMeta.includes(f.key) && f.val)
  );

  // Avoid duplicating words that are already shown in "Used In" section
  const nonUsedChildren = $derived(word.children.filter((w) => !word.used_in.includes(w)));

  function sortParentsByOrigin(parents: string[], origin: string | null): string[] {
    if (parents.length <= 1 || !origin) return [...parents].sort();
    const clean = origin.replace(/[()/+ ]/g, '').toLowerCase();
    const posOf = (p: string) => {
      const stem = p.replace(/^-+|-+$/g, '').toLowerCase();
      if (!stem) return 999999;
      const idx = clean.indexOf(stem);
      if (idx !== -1) return idx;
      if (stem.length >= 4) {
        const idx4 = clean.indexOf(stem.slice(0, 4));
        if (idx4 !== -1) return idx4;
      }
      if (stem.length >= 3) {
        const idx3 = clean.indexOf(stem.slice(0, 3));
        if (idx3 !== -1) return idx3;
      }
      return 999999;
    };
    return [...parents].sort((a, b) => posOf(a) - posOf(b) || a.localeCompare(b));
  }

  const sortedParents = $derived(sortParentsByOrigin(word.parents, word.origin));
</script>

<article class="wd" class:wd-loading={loading}>
  <!-- ── HEAD ────────────────────────────────────────────────────── -->
  <div class="wd-head">
    <div class="wd-name">{word.name}</div>
    {#if word.affixes.length || word.spellings.length}
      <div class="wd-badges">
        {#each word.affixes as a}
          <button class="ui-word af-chip" onclick={() => clickAffix(a)}>{a}</button>
        {/each}
        {#each word.spellings as s}
          <span class="badge bd-spell">{s}</span>
        {/each}
      </div>
    {/if}
    <div class="wd-acts edit-fade" aria-hidden={app.readonly}>
      <button
        class="btn btn-ic btn-au"
        title={t('word.edit')}
        disabled={app.readonly}
        onclick={() => {
          app.panel = 'word-form';
          app.editing = true;
        }}
      >
        <Icon name="edit" size={app.currentPlatform === 'android' ? 18 : 16} />
      </button>
      <button
        class="btn btn-ic btn-r"
        title={t('word.delete')}
        disabled={app.readonly}
        onclick={() => (confirmDel = true)}
      >
        <Icon name="delete" size={app.currentPlatform === 'android' ? 18 : 16} />
      </button>
    </div>
  </div>

  <!-- ── META CHIPS ─────────────────────────────────────────────── -->
  {#if visibleMeta.length > 0}
    <div class="meta-row">
      {#each visibleMeta as f}
        <div class="meta-chip">
          <span class="mc-lbl">{f.label}</span>
          <span class="mc-val">{f.val}</span>
        </div>
      {/each}
    </div>
  {/if}

  <!-- ── ORIGINS ────────────────────────────────────────────────── -->
  {#if word.origin || word.origin_x}
    <div class="origin-box">
      <div class="sec-title">{t('word.origins')}</div>
      <div class="origin-text">{word.origin || ''}{word.origin_x ? ` = ${word.origin_x}` : ''}</div>
    </div>
  {/if}

  <!-- ── DEFINITIONS ───────────────────────────────────────────── -->
  <!-- sec-row: symmetric padding so + Add button has equal space top/bottom from divider line -->
  <div class="sec-row">
    <span class="sec-title">{t('word.definitions')}</span>
    <button
      class="btn btn-g btn-sm edit-fade"
      aria-hidden={app.readonly}
      disabled={app.readonly}
      onclick={startNewDef}
    >
      {t('word.addDef')}
    </button>
  </div>

  <ol class="def-list">
    {#each word.definitions as d}
      {#if editingDef === d.id}
        <li class="def-item def-form">{@render defEditor()}</li>
      {:else}
        <li class="def-item">
          <div class="def-head">
            {#if d.language}
              <span class="def-lang" title={t('word.defLangTitle')}>{d.language}</span>
            {/if}
            {#if d.usage}
              {@const tip = app.prefs.showTooltips ? usageTip(d.usage) : null}
              <span
                class="def-usage"
                class:has-tip={!!tip}
                title={tip ?? undefined}
                role="button"
                tabindex="0"
                onclick={(e) => handleTooltipClick(e, tip || '')}
                onkeydown={(e) => e.key === 'Enter' && handleTooltipClick(e, tip || '')}
              >
                {d.usage.replace('%', word.name)}
              </span>
            {/if}
            {#if d.grammar}
              {@const tip = app.prefs.showTooltips ? grammarTip(d.grammar) : null}
              <span
                class="def-grammar"
                class:has-tip={!!tip}
                title={tip ?? undefined}
                role="button"
                tabindex="0"
                onclick={(e) => handleTooltipClick(e, tip || '')}
                onkeydown={(e) => e.key === 'Enter' && handleTooltipClick(e, tip || '')}
              >
                ({d.grammar})
              </span>
            {/if}
            {#if d.tags}
              {@const tip = app.prefs.showTooltips ? tagsTip(d.tags) : null}
              <span
                class="def-tags"
                class:has-tip={!!tip}
                title={tip ?? undefined}
                role="button"
                tabindex="0"
                onclick={(e) => handleTooltipClick(e, tip || '')}
                onkeydown={(e) => e.key === 'Enter' && handleTooltipClick(e, tip || '')}
              >
                [{d.tags}]
              </span>
            {/if}
            <div class="def-acts edit-fade" aria-hidden={app.readonly}>
              <button
                class="btn btn-ic btn-ghost"
                disabled={app.readonly}
                onclick={() => startEditDef(d)}
              >
                <Icon name="edit" size={app.currentPlatform === 'android' ? 18 : 16} />
              </button>
              <button
                class="btn btn-ic btn-ghost btn-r"
                disabled={app.readonly}
                onclick={() => deleteDef(d.id, word.id)}
              >
                <Icon name="delete" size={app.currentPlatform === 'android' ? 18 : 16} />
              </button>
            </div>
          </div>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="def-body" onclick={handleXref} onkeydown={handleXref}>
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            {@html renderBody(d.body)}
          </div>
        </li>
      {/if}
    {/each}
    {#if newDef}<li class="def-item def-form">{@render defEditor()}</li>{/if}
  </ol>

  <!-- ── NOTES ──────────────────────────────────────────────────── -->
  {#if word.notes}
    <div class="sec-row"><span class="sec-title">{t('word.notes')}</span></div>
    <div class="notes-text">{word.notes}</div>
  {/if}

  <!-- ── USED IN ────────────────────────────────────────────────── -->
  {#if word.used_in.length > 0}
    <div class="sec-row no-rule">
      <button class="sec-toggle" onclick={() => (usedInOpen = !usedInOpen)}>
        <span class="sec-title">{t('word.usedIn')}</span>
        <span class="sec-cnt">{word.used_in.length}</span>
        <span class="sec-arrow" class:open={usedInOpen}>›</span>
      </button>
    </div>
    {#if usedInOpen}
      <div class="used-in">
        {#each word.used_in as w}
          <button class="ui-word" onclick={() => selectWordByName(w)}>
            {w}
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  <!-- ── PARENTS ───────────────────────────────────────────────── -->
  {#if sortedParents.length > 0}
    <div class="sec-row no-rule">
      <button class="sec-toggle" onclick={() => (parentsOpen = !parentsOpen)}>
        <span class="sec-title">{t('word.parents')}</span>
        <span class="sec-cnt">{sortedParents.length}</span>
        <span class="sec-arrow" class:open={parentsOpen}>›</span>
      </button>
    </div>
    {#if parentsOpen}
      <div class="used-in">
        {#each sortedParents as w}
          <button class="ui-word" onclick={() => selectWordByName(w)}>
            {w}
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  <!-- ── CHILDREN ──────────────────────────────────────────────── -->
  {#if nonUsedChildren.length > 0}
    <div class="sec-row no-rule">
      <button class="sec-toggle" onclick={() => (childrenOpen = !childrenOpen)}>
        <span class="sec-title">{t('word.children')}</span>
        <span class="sec-cnt">{nonUsedChildren.length}</span>
        <span class="sec-arrow" class:open={childrenOpen}>›</span>
      </button>
    </div>
    {#if childrenOpen}
      <div class="used-in">
        {#each nonUsedChildren as w}
          <button class="ui-word" onclick={() => selectWordByName(w)}>
            {w}
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  <!-- Tooltip для Android -->
  {#if activeTooltip && app.currentPlatform === 'android'}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="tooltip-backdrop" onclick={closeTooltip}></div>
    <div
      class="tooltip-popup"
      role="dialog"
      aria-label={t('word.tooltipAria')}
      style="position: fixed; left: {activeTooltip.x}px; top: {activeTooltip.y}px; transform: translate(-50%, -100%);"
      onclick={(e) => {
        e.stopPropagation();
        closeTooltip();
      }}
      onkeydown={(e) => e.key === 'Escape' && closeTooltip()}
      tabindex="-1"
    >
      <div class="tooltip-content">
        {#each activeTooltip.content.split('\n') as line}
          {line}<br />
        {/each}
      </div>
    </div>
  {/if}
</article>

{#if confirmDel}
  <div
    class="modal-overlay"
    onclick={() => (confirmDel = false)}
    onkeydown={(e) => e.key === 'Escape' && (confirmDel = false)}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div class="modal" role="presentation" onclick={(e) => e.stopPropagation()}>
      <div class="modal-title">{t('word.deleteTitle', { name: word.name })}</div>
      <p class="modal-body">{t('word.deleteBody')}</p>
      <div class="modal-actions">
        <button class="btn" onclick={() => (confirmDel = false)}>{t('common.cancel')}</button>
        <button
          class="btn btn-r"
          onclick={() => {
            confirmDel = false;
            deleteWord(word.id);
          }}
        >
          {t('common.delete')}
        </button>
      </div>
    </div>
  </div>
{/if}

{#snippet defEditor()}
  <div class="def-editor">
    <div class="form-row">
      <div class="fg">
        <label for="def-grammar">{t('def.grammar')}</label>
        <input
          id="def-grammar"
          class="fi"
          class:dirty={defForm.grammar !== defInitial.grammar}
          bind:value={defForm.grammar}
          placeholder={t('def.grammarPh')}
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="def-usage">{t('def.usage')}</label>
        <input
          id="def-usage"
          class="fi"
          class:dirty={defForm.usage !== defInitial.usage}
          bind:value={defForm.usage}
          placeholder={t('def.usagePh')}
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="def-tags">{t('def.tags')}</label>
        <input
          id="def-tags"
          class="fi"
          class:dirty={defForm.tags !== defInitial.tags}
          bind:value={defForm.tags}
          placeholder={t('def.tagsPh')}
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="def-lang">{t('def.lang')}</label>
        <input
          id="def-lang"
          class="fi"
          class:dirty={defForm.language !== defInitial.language}
          bind:value={defForm.language}
          placeholder={t('def.langPh')}
          autocomplete="off"
        />
      </div>
    </div>
    <div class="fg" style="margin-bottom:.65rem">
      <label for="def-body">{t('def.body')}</label>
      <textarea
        id="def-body"
        class="fta"
        class:dirty={defForm.body !== defInitial.body}
        bind:value={defForm.body}
        rows="3"></textarea>
    </div>
    <div style="display:flex;gap:.4rem">
      <button class="btn btn-g btn-sm" onclick={submitDef}>{t('common.save')}</button>
      <button class="btn btn-sm" onclick={cancelDef}>{t('common.cancel')}</button>
    </div>
  </div>
{/snippet}

<style>
  /* ── Word header ── */
  .wd {
    padding: 0 0 3.5rem;
    transition: opacity 130ms;
  }
  .wd-loading {
    opacity: 0.4;
    pointer-events: none;
  }
  .wd-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.65rem;
  }
  .wd-name {
    font-size: var(--fs-xl);
    font-weight: 700;
    color: var(--text);
    font-style: italic;
    line-height: 1.2;
  }
  .wd-badges {
    display: flex;
    gap: 0.28rem;
    flex-wrap: wrap;
    align-items: center;
    flex: 1;
    padding-top: 0.2rem; /* optical alignment with name baseline */
  }
  .wd-acts {
    display: flex;
    gap: 0.25rem;
    margin-left: auto;
    flex-shrink: 0;
  }

  /* ── Meta chips ── */
  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.28rem;
    margin-bottom: 0.45rem;
  }
  .meta-chip {
    display: inline-flex;
    flex-direction: column;
    gap: 0.08rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.25rem 0.52rem;
    min-width: 0;
    max-width: 100%;
  }
  /* mc-lbl and mc-val are global classes from App.svelte */
  .meta-chip :global(.mc-val) {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ── Origins ── */
  .origin-box {
    background: var(--surf2);
    border: 1px solid var(--border);
    border-left: 2px solid var(--border3);
    border-radius: var(--r-md);
    padding: 0.5rem 0.85rem;
    margin-bottom: 0;
  }
  .origin-box .sec-title {
    margin-bottom: 0.2rem;
  }
  .origin-text {
    font-size: var(--fs-sm);
    color: var(--text2);
    font-style: italic;
    line-height: 1.5;
  }

  /* ── Definitions ── */
  /* sec-row is global: symmetric padding keeps button away from border line */
  .def-list {
    list-style: decimal;
    padding-left: 1.75rem;
    margin-top: 0.15rem;
  }
  .def-item {
    padding: 0.3rem 0 0.35rem 0.2rem;
    border-bottom: 1px solid var(--border);
  }
  .def-item:last-child {
    border-bottom: none;
  }

  .def-head {
    display: flex;
    align-items: center;
    gap: 0.28rem;
    flex-wrap: wrap;
    margin-bottom: 0.12rem;
    min-height: 26px; /* match btn-ic height */
  }
  .def-lang {
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text3);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 0 0.25rem;
    line-height: 1.35;
  }
  .def-usage {
    font-size: var(--fs-sm);
    color: var(--gold);
    font-weight: 600;
  }
  .def-grammar {
    font-size: var(--fs-sm);
    color: var(--teal);
  }
  .def-tags {
    font-size: var(--fs-xs);
    color: var(--text3);
  }
  .has-tip {
    cursor: help;
  }

  /* ── Def action buttons ── */
  /* margin-left:auto pushes to right; gap:.1rem between edit+delete */
  .def-acts {
    margin-left: auto;
    display: flex;
    gap: 0.25rem;
    opacity: 0;
    transition: opacity 140ms;
    flex-shrink: 0;
  }
  .def-item:hover .def-acts {
    opacity: 1;
  }
  @media (max-width: 640px) {
    .def-acts {
      opacity: 1;
    }
  }

  .def-body {
    font-size: var(--fs-base);
    color: var(--text);
    line-height: 1.65;
  }
  .def-form {
    list-style: none;
    margin-left: -1.75rem;
    padding: 0.4rem 0.2rem;
  }
  .def-editor {
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.65rem 0.75rem;
  }

  /* ── Notes / Used-in ── */
  .notes-text {
    font-size: var(--fs-base);
    color: var(--text2);
    padding: 0.4rem 0.52rem;
    background: var(--surf2);
    border-radius: var(--r-md);
    margin-top: 0.35rem;
    line-height: 1.65;
  }
  .used-in {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-top: 0.35rem;
  }
  .ui-word {
    padding: 3px 8px;
    border-radius: var(--r-sm);
    font-size: var(--fs-xs);
    font-family: 'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace;
    cursor: pointer;
    background: var(--surf2);
    border: 1px solid var(--border);
    color: var(--text2);
    transition: all 140ms;
    -webkit-tap-highlight-color: transparent;
  }
  .ui-word:hover {
    color: var(--gold);
    border-color: var(--gold-d);
    background: var(--gold-g);
  }
  .af-chip {
    background: var(--green-g);
    border-color: var(--green-d);
    color: var(--green);
  }
  .af-chip:hover {
    background: var(--green-g);
    border-color: var(--green);
    color: var(--green);
    filter: brightness(1.15);
  }

  /* ── Used In collapsible header ── */
  /* sec-row is global; toggle button fills it */
  .sec-toggle {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    width: 100%;
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    text-align: left;
    font: inherit;
    -webkit-tap-highlight-color: transparent;
  }
  .sec-toggle:hover .sec-title {
    opacity: 0.75;
  }
  /* extend the divider line after the arrow */
  .sec-toggle::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
  }
  .sec-cnt {
    font-size: var(--fs-label);
    font-weight: 700;
    padding: 2px 6px;
    border-radius: var(--r-sm);
    background: var(--surf2);
    color: var(--text2);
    border: 1px solid var(--border);
    flex-shrink: 0;
  }
  .sec-arrow {
    font-size: var(--fs-md);
    color: var(--text3);
    flex-shrink: 0;
    transform: rotate(90deg);
    transition: transform 180ms ease;
    display: inline-block;
    line-height: 1;
  }
  .sec-arrow.open {
    transform: rotate(-90deg);
  }
  /* row whose sec-toggle already draws the rule via ::after */
  .sec-row.no-rule {
    border-bottom: none;
  }

  /* Tooltip для Android */
  .tooltip-backdrop {
    position: fixed;
    inset: 0;
    z-index: 999;
    background: transparent;
  }

  .tooltip-popup {
    background: var(--surf);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    box-shadow: 0 4px 12px var(--shd);
    padding: 0.5rem;
    max-width: 200px;
    z-index: 1000;
    font-size: var(--fs-sm);
    line-height: 1.4;
    color: var(--text);
  }

  .tooltip-content {
    white-space: pre-wrap;
  }
</style>
