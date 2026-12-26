<!-- eslint-disable svelte/no-at-html-tags -->
<script lang="ts">
  import {
    app,
    deleteWord,
    saveDef,
    deleteDef,
    requestDelete,
    selectWord,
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
  import type { WordDetail, Definition, WordRef } from '../../types';

  const { word, loading = false }: { word: WordDetail; loading?: boolean } = $props();

  let editingDef = $state<number | null>(null);
  let newDef = $state(false);
  let defInitial = $state({ grammar: '', usage: '', body: '', tags: '', language: 'en' });
  let defForm = $state({ grammar: '', usage: '', body: '', tags: '', language: 'en' });
  let defsOpen = $state(true);
  let usedInOpen = $state(false);
  let parentsOpen = $state(true);
  let childrenOpen = $state(true);
  let localDefLangs = $state<string[]>([]);
  let langMenuOpen = $state(false);

  function normLang(l: string | null | undefined): string {
    return l?.trim().toLowerCase() || 'en';
  }

  $effect(() => {
    void word.id;
    defsOpen = app.prefs.defOpenDefs;
    usedInOpen = app.prefs.defOpenUsedIn;
    parentsOpen = app.prefs.defOpenParents;
    childrenOpen = app.prefs.defOpenChildren;
    localDefLangs = [...app.prefs.defLangs];
    langMenuOpen = false;
  });

  const availableLangs = $derived.by(() => {
    const set = new Set<string>();
    for (const d of word.definitions) {
      set.add(normLang(d.language));
    }
    return [...set].sort();
  });

  const langFilterState = $derived.by(() => {
    if (availableLangs.length === 0) {
      return { effective: [] as string[], fallback: false };
    }
    if (localDefLangs.length === 0) {
      return { effective: [] as string[], fallback: false };
    }
    const matched = localDefLangs.filter((l) => availableLangs.includes(l));
    if (matched.length === 0) {
      return { effective: [] as string[], fallback: true };
    }
    return { effective: matched, fallback: false };
  });

  const visibleDefs = $derived(
    langFilterState.effective.length === 0
      ? word.definitions
      : word.definitions.filter((d) => langFilterState.effective.includes(normLang(d.language)))
  );

  const groupedDefs = $derived.by(() => {
    const map = new Map<string, Definition[]>();
    for (const d of visibleDefs) {
      const code = normLang(d.language);
      const arr = map.get(code);
      if (arr) arr.push(d);
      else map.set(code, [d]);
    }
    return [...map.entries()];
  });

  const singleExplicitLang = $derived(
    app.prefs.defLangs.length === 1 &&
      !langFilterState.fallback &&
      localDefLangs.length === 1 &&
      localDefLangs[0] === app.prefs.defLangs[0]
  );

  const showHeaderLangControls = $derived(availableLangs.length > 0 && !singleExplicitLang);

  function toggleLocalDefLang(code: string) {
    if (localDefLangs.includes(code)) {
      localDefLangs = localDefLangs.filter((l) => l !== code);
    } else {
      localDefLangs = [...localDefLangs, code];
    }
  }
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
    defsOpen = true;
    newDef = true;
    editingDef = null;
    const defaultLang =
      langFilterState.effective.length === 1
        ? (langFilterState.effective[0] ?? 'en')
        : (app.prefs.defLangs[0] ?? 'en');
    const init = { grammar: '', usage: '', body: '', tags: '', language: defaultLang };
    defInitial = { ...init };
    defForm = { ...init };
  }
  function cancelDef() {
    editingDef = null;
    newDef = false;
  }
  async function submitDef() {
    if (!defForm.body.trim()) return;
    const savedLang = normLang(defForm.language);
    await saveDef(editingDef, word.id, {
      grammar: defForm.grammar || null,
      usage: defForm.usage || null,
      body: defForm.body,
      tags: defForm.tags || null,
      language: defForm.language.trim() || null,
    });
    if (localDefLangs.length > 0 && !localDefLangs.includes(savedLang)) {
      localDefLangs = [...localDefLangs, savedLang];
    }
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
    const ref = word.affix_refs?.find((r) => r.name === a || r.name.replace(/^-+|-+$/g, '') === a);
    if (ref?.id) {
      selectWord(ref.id);
      return;
    }
    selectAffixByName(a);
  }
  function clickRef(ref: { id: number | null; name: string }) {
    if (ref.id) {
      selectWord(ref.id);
      return;
    }
    selectWordByName(ref.name);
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

  interface NavRef {
    id: number | null;
    name: string;
  }

  function toNavRefs(names: string[], refs?: WordRef[]): NavRef[] {
    if (refs && refs.length > 0) {
      const covered = new Set(refs.map((r) => r.name));
      const extras = names.filter((n) => !covered.has(n)).map((name) => ({ id: null, name }));
      return [...refs, ...extras];
    }
    return names.map((name) => ({ id: null, name }));
  }

  const usedInRefs = $derived(toNavRefs(word.used_in, word.used_in_refs));
  const parentRefs = $derived(toNavRefs(word.parents, word.parent_refs));
  const childRefs = $derived(toNavRefs(word.children, word.child_refs));

  // Avoid duplicating words that are already shown in "Used In" section
  const nonUsedChildren = $derived.by(() => {
    const usedIds = new Set(usedInRefs.map((r) => r.id).filter((id): id is number => id !== null));
    const usedNames = new Set(usedInRefs.filter((r) => r.id === null).map((r) => r.name));
    const usedAllNames = new Set(word.used_in);
    return childRefs.filter((r) => {
      if (r.id !== null) {
        return !usedIds.has(r.id) && !usedNames.has(r.name);
      }
      return !usedAllNames.has(r.name);
    });
  });

  function sortParentsByOrigin(parents: NavRef[], origin: string | null): NavRef[] {
    if (parents.length <= 1 || !origin) {
      return [...parents].sort((a, b) => a.name.localeCompare(b.name));
    }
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
    return [...parents].sort(
      (a, b) => posOf(a.name) - posOf(b.name) || a.name.localeCompare(b.name)
    );
  }

  const ORIGIN_SEP = ' | ';

  const ORIGIN_LANG_MAP: Record<string, string> = {
    E: 'en',
    R: 'ru',
    F: 'fr',
    G: 'de',
    S: 'es',
    C: 'zh',
    H: 'hi',
    J: 'ja',
  };

  interface OriginSegment {
    text: string;
    active: boolean;
  }

  function parseOriginSegments(
    origin: string | null,
    activeLangs: Set<string>
  ): OriginSegment[] | null {
    if (!origin || !origin.includes('|')) return null;
    const parts = origin.split('|').map((s) => s.trim());
    let hasLangCode = false;
    const segments = parts.map((text) => {
      const m = /^\d+\/\d+([A-Z])\b/.exec(text);
      const code = m?.[1];
      if (!code) return { text, active: false };
      hasLangCode = true;
      const iso = ORIGIN_LANG_MAP[code];
      return { text, active: Boolean(iso && activeLangs.has(iso)) };
    });
    return hasLangCode ? segments : null;
  }

  const activeDefLangs = $derived(
    new Set((word.definitions ?? []).map((d) => (d.language || 'en').toLowerCase()))
  );
  const originSegments = $derived(parseOriginSegments(word.origin, activeDefLangs));

  const sortedParents = $derived(sortParentsByOrigin(parentRefs, word.origin));
</script>

<article class={['wd', { 'wd-loading': loading }]}>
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
        class="btn btn-ic btn-keycap"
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
        class="btn btn-ic btn-keycap btn-r"
        title={t('word.delete')}
        disabled={app.readonly}
        onclick={() =>
          requestDelete({
            title: t('confirm.deleteTitle'),
            message: t('confirm.deleteWordMsg', { name: word.name }),
            warning:
              word.definitions.length > 0
                ? t('confirm.deleteWordWarn', { count: word.definitions.length })
                : '',
            onConfirm: () => deleteWord(word.id),
          })}
      >
        <Icon name="delete" size={app.currentPlatform === 'android' ? 18 : 16} />
      </button>
    </div>
  </div>

  <!-- ── META CHIPS + ORIGINS ───────────────────────────────────── -->
  {#if visibleMeta.length > 0 || ((word.origin || word.origin_x) && app.prefs.visibleMeta.includes('origin'))}
    <div class="meta-stack">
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

      {#if (word.origin || word.origin_x) && app.prefs.visibleMeta.includes('origin')}
        <div class="origin-box">
          <div class="mc-lbl">{t('word.origins')}</div>
          <div class="origin-text">
            {#if originSegments}
              <span class="origin-segs">
                {#each originSegments as seg, i}
                  {#if i > 0}
                    <span class="origin-sep">{ORIGIN_SEP}</span>
                  {/if}
                  <span class={['origin-seg', { 'origin-seg-active': seg.active }]}>
                    {seg.text}
                  </span>
                {/each}
              </span>
            {:else}
              {word.origin || ''}
            {/if}{word.origin_x ? ` = ${word.origin_x}` : ''}
          </div>
        </div>
      {/if}
    </div>
  {/if}

  <!-- ── DEFINITIONS ───────────────────────────────────────────── -->
  <!-- sec-row: symmetric padding so + Add button has equal space top/bottom from divider line -->
  <div class="sec-row no-rule sec-row-defs">
    <button class="sec-toggle sec-toggle-defs" onclick={() => (defsOpen = !defsOpen)}>
      <span class="sec-title">{t('word.definitions')}</span>
    </button>
    {#if showHeaderLangControls}
      {#if availableLangs.length <= 3}
        <div class="def-lang-bar" role="group" aria-label={t('tools.set.defLangs')}>
          {#each availableLangs as code}
            {const isOn = $derived(
              localDefLangs.length === 0 || langFilterState.effective.includes(code)
            )}
            <button
              type="button"
              class={['def-lang-btn', { on: isOn }]}
              aria-pressed={isOn}
              onclick={() => toggleLocalDefLang(code)}
            >
              {code.toUpperCase()}
            </button>
          {/each}
        </div>
      {:else}
        <div class="def-lang-drop">
          <button
            type="button"
            class="def-lang-btn on"
            aria-haspopup="true"
            aria-expanded={langMenuOpen}
            onclick={() => (langMenuOpen = !langMenuOpen)}
          >
            {langFilterState.effective.length === 0
              ? t('tools.set.defLangsAll')
              : langFilterState.effective.map((l) => l.toUpperCase()).join(', ')} ▾
          </button>
          {#if langMenuOpen}
            <button
              type="button"
              class="def-lang-backdrop"
              aria-label={t('app.close')}
              onclick={() => (langMenuOpen = false)}
            ></button>
            <div class="def-lang-menu" role="group" aria-label={t('tools.set.defLangs')}>
              {#each availableLangs as code}
                {const isOn = $derived(
                  localDefLangs.length === 0 || langFilterState.effective.includes(code)
                )}
                <button
                  type="button"
                  class={['def-lang-opt', { on: isOn }]}
                  aria-pressed={isOn}
                  onclick={() => toggleLocalDefLang(code)}
                >
                  {code.toUpperCase()}
                </button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    {/if}
    <button
      type="button"
      class="sec-tail-toggle"
      onclick={() => (defsOpen = !defsOpen)}
      aria-label={t('word.definitions')}
      title={visibleDefs.length !== word.definitions.length
        ? `${visibleDefs.length} / ${word.definitions.length}`
        : undefined}
    >
      <span class="sec-cnt">{visibleDefs.length}</span>
      <span class={['sec-arrow', { open: defsOpen }]}>›</span>
    </button>
    {#if !app.readonly}
      <button class="btn btn-g btn-sm btn-keycap def-add-btn" onclick={startNewDef}>
        {t('word.addDef')}
      </button>
    {/if}
  </div>

  {#snippet defItemRow(d: Definition)}
    <li class="def-item">
      <div class="def-head">
        {#if d.usage}
          {const tip = $derived(app.prefs.showTooltips ? usageTip(d.usage) : null)}
          <span
            class={['def-usage', { 'has-tip': !!tip }]}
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
          {const tip = $derived(app.prefs.showTooltips ? grammarTip(d.grammar) : null)}
          <span
            class={['def-grammar', { 'has-tip': !!tip }]}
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
          {const tip = $derived(app.prefs.showTooltips ? tagsTip(d.tags) : null)}
          <span
            class={['def-tags', { 'has-tip': !!tip }]}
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
            class="btn btn-ic btn-keycap"
            disabled={app.readonly}
            onclick={() => startEditDef(d)}
          >
            <Icon name="edit" size={app.currentPlatform === 'android' ? 18 : 16} />
          </button>
          <button
            class="btn btn-ic btn-keycap btn-r"
            disabled={app.readonly}
            onclick={() =>
              requestDelete({
                title: t('confirm.deleteTitle'),
                message: t('confirm.deleteDefMsg', {
                  name: d.body.length > 48 ? `${d.body.slice(0, 48)}…` : d.body,
                }),
                onConfirm: () => deleteDef(d.id, word.id),
              })}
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
  {/snippet}

  {#if editingDef !== null || newDef}
    <div class="def-form-wrap">{@render defEditor()}</div>
  {:else if defsOpen}
    {#if groupedDefs.length > 1}
      {#each groupedDefs as [langCode, defs]}
        <div class="def-lang-group">
          <div class="def-lang-group-hdr">{langCode.toUpperCase()}</div>
          <ol class="def-list">
            {#each defs as d}
              {@render defItemRow(d)}
            {/each}
          </ol>
        </div>
      {/each}
    {:else}
      <ol class="def-list">
        {#each visibleDefs as d}
          {@render defItemRow(d)}
        {/each}
      </ol>
    {/if}
  {/if}

  <!-- ── NOTES ──────────────────────────────────────────────────── -->
  {#if word.notes}
    <div class="sec-row"><span class="sec-title">{t('word.notes')}</span></div>
    <div class="notes-text">{word.notes}</div>
  {/if}

  <!-- ── USED IN ────────────────────────────────────────────────── -->
  {#if usedInRefs.length > 0}
    <div class="sec-row no-rule">
      <button class="sec-toggle" onclick={() => (usedInOpen = !usedInOpen)}>
        <span class="sec-title">{t('word.usedIn')}</span>
        <span class="sec-cnt">{usedInRefs.length}</span>
        <span class={['sec-arrow', { open: usedInOpen }]}>›</span>
      </button>
    </div>
    {#if usedInOpen}
      <div class="used-in">
        {#each usedInRefs as w}
          <button class="ui-word" onclick={() => clickRef(w)}>
            {w.name}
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
        <span class={['sec-arrow', { open: parentsOpen }]}>›</span>
      </button>
    </div>
    {#if parentsOpen}
      <div class="used-in">
        {#each sortedParents as w}
          <button class="ui-word" onclick={() => clickRef(w)}>
            {w.name}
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
        <span class={['sec-arrow', { open: childrenOpen }]}>›</span>
      </button>
    </div>
    {#if childrenOpen}
      <div class="used-in">
        {#each nonUsedChildren as w}
          <button class="ui-word" onclick={() => clickRef(w)}>
            {w.name}
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  <!-- Tooltip для Android -->
  {#if activeTooltip && app.currentPlatform === 'android'}
    <div class="tooltip-backdrop" role="presentation" onclick={closeTooltip}></div>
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

{#snippet defEditor()}
  <div class="def-editor">
    <div class="form-row">
      <div class="fg">
        <label for="def-grammar">{t('def.grammar')}</label>
        <input
          id="def-grammar"
          class={['fi', { dirty: defForm.grammar !== defInitial.grammar }]}
          bind:value={defForm.grammar}
          placeholder={t('def.grammarPh')}
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="def-usage">{t('def.usage')}</label>
        <input
          id="def-usage"
          class={['fi', { dirty: defForm.usage !== defInitial.usage }]}
          bind:value={defForm.usage}
          placeholder={t('def.usagePh')}
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="def-tags">{t('def.tags')}</label>
        <input
          id="def-tags"
          class={['fi', { dirty: defForm.tags !== defInitial.tags }]}
          bind:value={defForm.tags}
          placeholder={t('def.tagsPh')}
          autocomplete="off"
        />
      </div>
      <div class="fg">
        <label for="def-lang">{t('def.lang')}</label>
        <input
          id="def-lang"
          class={['fi', { dirty: defForm.language !== defInitial.language }]}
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
        class={['fta', { dirty: defForm.body !== defInitial.body }]}
        bind:value={defForm.body}
        rows="3"></textarea>
    </div>
    <div style="display:flex;gap:.4rem">
      <button class="btn btn-g btn-sm btn-keycap" onclick={submitDef}>{t('common.save')}</button>
      <button class="btn btn-sm btn-keycap" onclick={cancelDef}>{t('common.cancel')}</button>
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
    gap: var(--gap-sm);
    flex-wrap: wrap;
    margin-bottom: 0.65rem;
  }
  .wd-name {
    font-size: var(--fs-xl);
    font-weight: 700;
    color: var(--text);
    line-height: 1.2;
  }
  .wd-badges {
    display: flex;
    gap: var(--gap-xs);
    flex-wrap: wrap;
    align-items: center;
    flex: 1;
    padding-top: 0.2rem; /* optical alignment with name baseline */
  }
  .wd-acts {
    display: flex;
    gap: var(--gap-xs);
    margin-left: auto;
    flex-shrink: 0;
  }

  /* ── Meta chips ── */
  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin-bottom: var(--sp-2);
  }
  .meta-chip {
    display: inline-flex;
    flex-direction: column;
    gap: 0.14rem;
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.36rem 0.68rem;
    min-width: 4.5rem;
    max-width: 100%;
  }
  @media (max-width: 640px) {
    .meta-chip {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      padding: 0.34rem 0.55rem;
    }
  }
  .meta-chip :global(.mc-val) {
    display: block;
    text-align: left;
    width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ── Origins ── */
  .meta-stack {
    display: inline-flex;
    flex-direction: column;
    max-width: 100%;
  }
  @media (max-width: 640px) {
    .meta-stack {
      display: flex;
      width: 100%;
    }
  }
  .origin-box {
    display: flex;
    flex-direction: column;
    width: 100%;
    box-sizing: border-box;
    gap: var(--gap-xs);
    background: var(--surf2);
    border: 1px solid var(--border);
    border-left: 2px solid var(--border3);
    border-radius: var(--r-md);
    padding: var(--sp-2) var(--sp-3);
    margin-bottom: var(--sp-1);
  }
  .origin-text {
    font-size: var(--fs-sm);
    color: var(--text);
    font-style: italic;
    line-height: 1.5;
  }
  .origin-segs {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
  }
  .origin-seg {
    color: var(--text2);
  }
  .origin-seg-active {
    color: var(--gold);
  }
  .origin-sep {
    color: var(--text3);
    font-style: normal;
    white-space: pre;
  }

  /* ── Definitions ── */
  /* sec-row is global: symmetric padding keeps button away from border line */
  .def-form-wrap {
    margin-top: var(--sp-1);
    margin-bottom: var(--sp-1);
  }
  .def-list {
    list-style: none;
    counter-reset: def-idx;
    padding-left: 0;
    margin: 0 0 var(--sp-1);
  }
  .def-item {
    counter-increment: def-idx;
    padding: var(--sp-1) 0 var(--sp-2);
    border-bottom: 1px solid var(--border);
  }
  .def-item:last-child {
    border-bottom: none;
  }

  .def-head {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    flex-wrap: wrap;
    padding-left: 0;
    margin-bottom: var(--sp-1);
    min-height: calc(var(--kc-hdr-h) + 2px); /* match btn-ic.btn-keycap height + 2px shadow */
  }
  .def-head::before {
    content: counter(def-idx) '.';
    color: var(--text2);
    font-variant-numeric: tabular-nums;
    margin-right: 2px;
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
    gap: var(--sp-1);
    opacity: 0;
    transition: opacity var(--tr-fast);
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
    padding-left: 0;
    margin-left: 0;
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
    padding: var(--sp-2) var(--sp-3);
    background: var(--surf2);
    border-radius: var(--r-md);
    margin: var(--sp-1) 0;
    line-height: 1.65;
  }
  .used-in {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-xs);
    margin: var(--sp-1) 0;
  }
  .ui-word {
    padding: 3px 8px;
    border-radius: var(--r-sm);
    font-size: var(--fs-xs);
    font-family: var(--font-mono);
    cursor: pointer;
    background: var(--surf2);
    border: 1px solid var(--border);
    color: var(--text2);
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast);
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

  /* ── Section accordion headers (unified 4px rhythm) ── */
  .sec-row-defs {
    gap: var(--sp-2);
  }
  .def-add-btn {
    flex-shrink: 0;
    white-space: nowrap;
    height: var(--kc-hdr-h);
    margin: 0;
  }
  .sec-toggle-defs {
    flex: 1;
  }
  .sec-tail-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--gap-sm);
    flex-shrink: 0;
    background: none;
    border: none;
    cursor: pointer;
    padding: 0;
    font: inherit;
    -webkit-tap-highlight-color: transparent;
  }
  .def-lang-bar {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    flex-shrink: 0;
  }
  .def-lang-drop {
    position: relative;
    flex-shrink: 0;
  }
  .def-lang-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    font-family: inherit;
    font-size: var(--fs-label);
    font-weight: 700;
    letter-spacing: 0.06em;
    padding: 0 6px;
    border-radius: var(--r-sm);
    background: var(--surf2);
    color: var(--text3);
    border: 1px solid var(--border);
    cursor: pointer;
    line-height: 1;
    transition:
      background var(--tr-fast),
      border-color var(--tr-fast),
      color var(--tr-fast);
  }
  .def-lang-btn:hover {
    color: var(--text);
    border-color: var(--border2);
  }
  .def-lang-btn.on {
    color: var(--gold);
    background: var(--gold-g);
    border-color: var(--gold-d);
  }
  .def-lang-btn:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
  .def-lang-backdrop {
    position: fixed;
    inset: 0;
    background: transparent;
    border: none;
    padding: 0;
    z-index: var(--z-dropdown);
    cursor: default;
  }
  .def-lang-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    min-width: 72px;
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-md);
    box-shadow: 0 6px 18px var(--shd-lg);
    padding: 0.2rem;
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: calc(var(--z-dropdown) + 1);
  }
  .def-lang-opt {
    font-family: inherit;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-align: left;
    padding: 0.28rem 0.5rem;
    border: none;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--text2);
    cursor: pointer;
  }
  .def-lang-opt:hover {
    background: var(--sb-hover);
  }
  .def-lang-opt.on {
    color: var(--gold);
    background: var(--gold-g);
  }
  .def-lang-group + .def-lang-group {
    margin-top: 0.5rem;
  }
  .def-lang-group-hdr {
    font-size: var(--fs-label);
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--text3);
    margin: 0.2rem 0 0.1rem;
  }
  .sec-toggle {
    display: flex;
    align-items: center;
    gap: var(--gap-sm);
    flex: 1;
    min-width: 0;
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
  /* divider line between title and right-aligned count + arrow */
  .sec-toggle::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
    order: 1;
  }
  .sec-cnt {
    order: 2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    min-width: 20px;
    font-size: var(--fs-label);
    font-weight: 700;
    line-height: 1;
    padding: 0 6px;
    border-radius: var(--r-sm);
    background: var(--surf2);
    color: var(--text2);
    border: 1px solid var(--border);
    flex-shrink: 0;
  }
  .sec-arrow {
    order: 3;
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
    z-index: calc(var(--z-toast) + 1);
    background: transparent;
  }

  .tooltip-popup {
    background: var(--surf);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    box-shadow: 0 4px 12px var(--shd);
    padding: 0.5rem;
    max-width: 200px;
    z-index: calc(var(--z-toast) + 2);
    font-size: var(--fs-sm);
    line-height: 1.4;
    color: var(--text);
  }

  .tooltip-content {
    white-space: pre-wrap;
  }
</style>
