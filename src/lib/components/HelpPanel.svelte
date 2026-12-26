<script lang="ts">
  import Icon from './Icon.svelte';
  import { i18n, t } from '../i18n/index.svelte';
  import { renderBody } from '../text';
  import {
    WORD_TYPES,
    COMMON_USAGES,
    GRAMMAR_CODES,
    CASE_TAGS,
    DEF_ABBREVIATIONS,
  } from '../data/lodGuide';

  type SectionId = 'structure' | 'el' | 'types' | 'usages' | 'grammar' | 'cases' | 'abbrevs';

  const ORIGIN_SEP = ' | ';

  let filterQ = $state('');
  const open = $state<Record<SectionId, boolean>>({
    structure: true,
    el: false,
    types: false,
    usages: false,
    grammar: false,
    cases: false,
    abbrevs: false,
  });

  const isRu = $derived(i18n.locale === 'ru');
  const q = $derived(filterQ.trim().toLowerCase());

  const wordTypes = $derived(
    WORD_TYPES[i18n.locale].filter(
      (r) => !q || r.code.toLowerCase().includes(q) || r.label.toLowerCase().includes(q)
    )
  );
  const usages = $derived(
    COMMON_USAGES[i18n.locale].filter(
      (r) => !q || r.code.toLowerCase().includes(q) || r.label.toLowerCase().includes(q)
    )
  );
  const grammarCodes = $derived(
    GRAMMAR_CODES[i18n.locale].filter(
      (r) => !q || r.code.toLowerCase().includes(q) || r.label.toLowerCase().includes(q)
    )
  );
  const caseTags = $derived(
    CASE_TAGS[i18n.locale].filter(
      (r) =>
        !q ||
        r.tag.toLowerCase().includes(q) ||
        r.littleWord.toLowerCase().includes(q) ||
        r.predicate.toLowerCase().includes(q) ||
        r.gloss.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
    )
  );
  const abbreviations = $derived(
    DEF_ABBREVIATIONS[i18n.locale].filter(
      (r) => !q || r.code.toLowerCase().includes(q) || r.label.toLowerCase().includes(q)
    )
  );

  function toggleSection(id: SectionId) {
    open[id] = !open[id];
  }

  function isOpen(id: SectionId, matchCount?: number): boolean {
    if (q && matchCount !== undefined) {
      return matchCount > 0;
    }
    return open[id];
  }
</script>

<div class="help-panel">
  <div class="hp-header">
    <div class="hp-title-row">
      <div class="hp-title-wrap">
        <Icon name="help" size={20} />
        <h2>{t('help.title')}</h2>
      </div>
      <div class="hp-header-right">
        <div class="hp-filter">
          <input
            type="text"
            class="hp-filter-input"
            placeholder={t('help.filterPh')}
            bind:value={filterQ}
          />
          {#if filterQ}
            <button
              class="hp-filter-clear"
              onclick={() => (filterQ = '')}
              aria-label={t('app.close')}
            >
              ×
            </button>
          {/if}
        </div>
      </div>
    </div>
  </div>

  {#if !q}
    <section id="sec-structure" class="hp-acc">
      <button class="hp-acc-head" onclick={() => toggleSection('structure')}>
        <span class="hp-acc-title">
          {isRu
            ? 'Логлан → Вернакулярный: структура статьи'
            : 'Loglan to Vernacular: Parts of the Entry'}
        </span>
        <span class={['hp-acc-chev', { open: open.structure }]}>▾</span>
      </button>
      {#if open.structure}
        <div class="hp-acc-body">
          <p class="hp-lead">
            {isRu
              ? 'Пример карточки слова в LOD Manager на примере предиката kliri:'
              : 'Example of a word card in LOD Manager using the predicate kliri:'}
          </p>

          <!-- Real LOD Manager word card preview -->
          <div class="hp-word-card">
            <div class="wd-head">
              <div class="wd-name">kliri</div>
              <div class="wd-badges">
                <span class="af-chip">kli</span>
              </div>
            </div>

            <div class="meta-row">
              <div class="meta-chip">
                <span class="mc-lbl">{t('word.meta.type')}</span>
                <span class="mc-val">C-Prim</span>
              </div>
              <div class="meta-chip">
                <span class="mc-lbl">{t('word.meta.source')}</span>
                <span class="mc-val">L4</span>
              </div>
              <div class="meta-chip">
                <span class="mc-lbl">{t('word.meta.year')}</span>
                <span class="mc-val">1975</span>
              </div>
              <div class="meta-chip">
                <span class="mc-lbl">{t('word.meta.rank')}</span>
                <span class="mc-val">1.0</span>
              </div>
              <div class="meta-chip">
                <span class="mc-lbl">{t('word.meta.match')}</span>
                <span class="mc-val">49%</span>
              </div>
            </div>

            <div class="origin-box">
              <div class="mc-lbl">{t('word.origins')}</div>
              <div class="origin-text">
                <span class="origin-segs">
                  <span class="origin-seg origin-seg-active">4/4E clear</span>
                  <span class="origin-sep">{ORIGIN_SEP}</span>
                  <span class="origin-seg">4/5J kirei</span>
                  <span class="origin-sep">{ORIGIN_SEP}</span>
                  <span class="origin-seg">3/4S clar o</span>
                  <span class="origin-sep">{ORIGIN_SEP}</span>
                  <span class="origin-seg">3/4F clair</span>
                  <span class="origin-sep">{ORIGIN_SEP}</span>
                  <span class="origin-seg">3/4G klar</span>
                  <span class="origin-sep">{ORIGIN_SEP}</span>
                  <span class="origin-seg origin-seg-active">3/5R liegk ioi</span>
                </span>
              </div>
            </div>

            <div class="sec-row no-rule sec-row-defs">
              <span class="sec-toggle">
                <span class="sec-title">{t('word.definitions')}</span>
              </span>
              <span class="def-lang-bar">
                <span class="def-lang-btn on">EN</span>
                <span class="def-lang-btn on">RU</span>
              </span>
              <span class="sec-tail">
                <span class="sec-cnt">6</span>
                <span class="sec-arrow open">›</span>
              </span>
            </div>

            <div class="def-lang-hdr">EN</div>
            <ol class="def-list">
              <li class="def-item">
                <div class="def-head">
                  <span class="def-grammar">(2a)</span>
                  <span class="def-tags">[G-J]</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody(
                    'G is «apparent»/«lucid»/«clearer»/more «transparent» than J, fig. understandable.'
                  )}
                </div>
              </li>
              <li class="def-item">
                <div class="def-head">
                  <span class="def-grammar">(av)</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('«clearly», as a predicate modifier.')}
                </div>
              </li>
              <li class="def-item">
                <div class="def-head">
                  <span class="def-usage">pu kliri</span>
                  <span class="def-grammar">(n)</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('a «lucidity»/«transparency»/«clarity», a spec. property.')}
                </div>
              </li>
            </ol>

            <div class="def-lang-hdr">RU</div>
            <ol class="def-list">
              <li class="def-item">
                <div class="def-head">
                  <span class="def-grammar">(2a)</span>
                  <span class="def-tags">[G-J]</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody(
                    'G «очевиднее»/«яснее»/«чётче»/«прозрачнее», чем J, перен. понятнее.'
                  )}
                </div>
              </li>
              <li class="def-item">
                <div class="def-head">
                  <span class="def-grammar">(av)</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('«ясно»/«отчётливо», как модификатор предиката.')}
                </div>
              </li>
              <li class="def-item">
                <div class="def-head">
                  <span class="def-usage">pu kliri</span>
                  <span class="def-grammar">(n)</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('«ясность»/«прозрачность»/«чёткость», частное свойство.')}
                </div>
              </li>
            </ol>

            <div class="hp-rel">
              <div class="sec-row no-rule">
                <span class="sec-toggle">
                  <span class="sec-title">{t('word.usedIn')}</span>
                  <span class="sec-cnt">5</span>
                  <span class="sec-arrow open">›</span>
                </span>
              </div>
              <div class="hp-rel-chips">
                <span class="hp-rel-chip">bliklimao</span>
                <span class="hp-rel-chip">klicea</span>
                <span class="hp-rel-chip">klimao</span>
                <span class="hp-rel-chip">klivia</span>
                <span class="hp-rel-chip">norkli</span>
                <span class="hp-rel-chip">…</span>
              </div>
            </div>
          </div>

          <div class="hp-grid-2">
            <div class="hp-card">
              <h4>{isRu ? 'Метаданные и происхождение' : 'Metadata & Origins'}</h4>
              <ul>
                <li>
                  <strong>{isRu ? 'Аффиксы:' : 'Affixes:'}</strong>
                  {isRu
                    ? 'короткие формы (напр. kli) для образования комплексов (от 0 до 3).'
                    : 'short forms (e.g. kli) used to build complexes (0 to 3).'}
                </li>
                <li>
                  <strong>{isRu ? 'Тип слова:' : 'Word Type:'}</strong>
                  {isRu
                    ? 'например, C-Prim (составной примитив).'
                    : 'e.g. C-Prim for Composite Primitive.'}
                </li>
                <li>
                  <strong>{isRu ? 'Происхождение:' : 'Origins:'}</strong>
                  {isRu
                    ? 'исходные слова языков-источников и % узнаваемости (49%), либо состав комплекса.'
                    : 'source language words and recognizability score (49%), or components for complexes.'}
                </li>
                <li>
                  <strong>{isRu ? 'Автор / Год:' : 'Source / Year:'}</strong>
                  {isRu
                    ? 'инициалы автора и год создания (L4, 1975 — издание Loglan 4&5).'
                    : 'author initials and coinage year (L4, 1975 edition).'}
                </li>
                <li>
                  <strong>{isRu ? 'Ранг:' : 'Rank:'}</strong>
                  {isRu
                    ? 'позиция в частотном списке Элен Итон (1940): 1.0 = первая тысяча понятий.'
                    : "position in Helen Eaton's Semantic Frequency List (1940): 1.0 = first 1000."}
                </li>
              </ul>
            </div>

            <div class="hp-card">
              <h4>{isRu ? 'Определения' : 'Definitions'}</h4>
              <ul>
                <li>
                  <strong>{isRu ? 'Употребление (pu kliri):' : 'Usage (pu kliri):'}</strong>
                  {isRu
                    ? 'словоформа, если определение относится к производному употреблению (напр. pu —).'
                    : 'form shown when the definition applies to a derived usage (e.g. pu —).'}
                </li>
                <li>
                  <strong>{isRu ? 'Грамматика (2a):' : 'Grammar (2a):'}</strong>
                  {isRu
                    ? 'код части речи; цифра 1–5 задаёт число мест (аргументов) предиката.'
                    : 'part-of-speech code; leading digit (1–5) gives predicate places.'}
                </li>
                <li>
                  <strong>{isRu ? 'Ключевые значения:' : 'Key Meanings:'}</strong>
                  {isRu
                    ? 'выделенные слова (apparent, lucid…) индексируются в поиске E→L.'
                    : 'highlighted words (apparent, lucid…) are indexed for English-to-Loglan search.'}
                </li>
                <li>
                  <strong>{isRu ? 'Падежные теги [G-J]:' : 'Case Tags [G-J]:'}</strong>
                  {isRu
                    ? 'семантические роли аргументов предиката.'
                    : 'semantic roles of each predicate argument.'}
                </li>
              </ul>
            </div>
          </div>
        </div>
      {/if}
    </section>

    <section id="sec-el" class="hp-acc">
      <button class="hp-acc-head" onclick={() => toggleSection('el')}>
        <span class="hp-acc-title">{isRu ? 'Вернакулярный → Логлан' : 'Vernacular to Loglan'}</span>
        <span class={['hp-acc-chev', { open: open.el }]}>▾</span>
      </button>
      {#if open.el}
        <div class="hp-acc-body">
          <p class="hp-lead">
            {isRu
              ? 'В поиске E→L определения сгруппированы по английским ключевым словам. Для абстракций вроде pu добавляется начальный падежный тег B:'
              : 'In E→L search, entries are grouped by English keyword. Abstractions like pu prepend an extra B case tag:'}
          </p>
          <div class="hp-word-card">
            <div class="wd-head">
              <div class="wd-name">energy</div>
            </div>
            <ol class="def-list">
              <li class="def-item">
                <div class="def-head">
                  <span class="def-usage">pu kaoflo</span>
                  <span class="def-grammar">(n)</span>
                  <span class="def-tags">[B G-J]</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('«energy», of persons, a spec. property.')}
                </div>
              </li>
              <li class="def-item">
                <div class="def-head">
                  <span class="def-usage">nerji</span>
                  <span class="def-grammar">(2n)</span>
                  <span class="def-tags">[G-J]</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('G has more «energy»/capacity for doing work than J (phys.).')}
                </div>
              </li>
              <li class="def-item">
                <div class="def-head">
                  <span class="def-usage">lopu nerji</span>
                  <span class="def-grammar">(n)</span>
                  <span class="def-tags">[B G-J]</span>
                </div>
                <div class="def-body">
                  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                  {@html renderBody('«energy», mass term.')}
                </div>
              </li>
            </ol>
          </div>
        </div>
      {/if}
    </section>
  {/if}

  <section id="sec-types" class="hp-acc">
    <button class="hp-acc-head" onclick={() => toggleSection('types')}>
      <span class="hp-acc-title">
        {isRu ? 'Типы слов' : 'Word Types'}
        <span class="hp-acc-cnt">{wordTypes.length}</span>
      </span>
      <span class={['hp-acc-chev', { open: isOpen('types', wordTypes.length) }]}>▾</span>
    </button>
    {#if isOpen('types', wordTypes.length)}
      <div class="hp-acc-body">
        <table class="data-table hp-table">
          <thead>
            <tr>
              <th class="col-code">{isRu ? 'Тип' : 'Type'}</th>
              <th>{isRu ? 'Описание' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {#each wordTypes as row}
              <tr>
                <td class="col-code"><code>{row.code}</code></td>
                <td>{row.label}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section id="sec-usages" class="hp-acc">
    <button class="hp-acc-head" onclick={() => toggleSection('usages')}>
      <span class="hp-acc-title">
        {isRu ? 'Частые употребления' : 'Some Common Usages'}
        <span class="hp-acc-cnt">{usages.length}</span>
      </span>
      <span class={['hp-acc-chev', { open: isOpen('usages', usages.length) }]}>▾</span>
    </button>
    {#if isOpen('usages', usages.length)}
      <div class="hp-acc-body">
        <table class="data-table hp-table">
          <thead>
            <tr>
              <th class="col-code">{isRu ? 'Форма' : 'Usage'}</th>
              <th>{isRu ? 'Описание' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {#each usages as row}
              <tr>
                <td class="col-code"><strong>{row.code}</strong></td>
                <td>{row.label}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section id="sec-grammar" class="hp-acc">
    <button class="hp-acc-head" onclick={() => toggleSection('grammar')}>
      <span class="hp-acc-title">
        {isRu ? 'Грамматические коды' : 'Grammar Codes'}
        <span class="hp-acc-cnt">{grammarCodes.length}</span>
      </span>
      <span class={['hp-acc-chev', { open: isOpen('grammar', grammarCodes.length) }]}>▾</span>
    </button>
    {#if isOpen('grammar', grammarCodes.length)}
      <div class="hp-acc-body">
        <table class="data-table hp-table">
          <thead>
            <tr>
              <th class="col-code">{isRu ? 'Код' : 'Code'}</th>
              <th>{isRu ? 'Часть речи / значение' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {#each grammarCodes as row}
              <tr>
                <td class="col-code"><code>{row.code}</code></td>
                <td>{row.label}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section id="sec-cases" class="hp-acc">
    <button class="hp-acc-head" onclick={() => toggleSection('cases')}>
      <span class="hp-acc-title">
        {isRu ? 'Падежные теги' : 'Case Tags (Table 4.1)'}
        <span class="hp-acc-cnt">{caseTags.length}</span>
      </span>
      <span class={['hp-acc-chev', { open: isOpen('cases', caseTags.length) }]}>▾</span>
    </button>
    {#if isOpen('cases', caseTags.length)}
      <div class="hp-acc-body hp-table-wrap">
        <table class="data-table hp-table hp-cases-table">
          <thead>
            <tr>
              <th class="col-tight">{isRu ? 'Тег' : 'Tag'}</th>
              <th class="col-tight">LW</th>
              <th class="col-pred">{isRu ? 'Предикат' : 'Predicate'}</th>
              <th class="col-tight">{isRu ? 'Предлог' : 'Prep'}</th>
              <th class="col-role">{isRu ? 'Семантическая роль' : 'Role'}</th>
            </tr>
          </thead>
          <tbody>
            {#each caseTags as row}
              <tr>
                <td class="col-tight"><code>{row.tag}</code></td>
                <td class="col-tight"><em>{row.littleWord}</em></td>
                <td class="col-pred">{row.predicate} ({row.gloss})</td>
                <td class="col-tight"><code>{row.prep}</code></td>
                <td class="col-role">{row.role}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section id="sec-abbrevs" class="hp-acc">
    <button class="hp-acc-head" onclick={() => toggleSection('abbrevs')}>
      <span class="hp-acc-title">
        {isRu ? 'Сокращения в определениях' : 'Abbreviations Used in Definitions'}
        <span class="hp-acc-cnt">{abbreviations.length}</span>
      </span>
      <span class={['hp-acc-chev', { open: isOpen('abbrevs', abbreviations.length) }]}>▾</span>
    </button>
    {#if isOpen('abbrevs', abbreviations.length)}
      <div class="hp-acc-body">
        <table class="data-table hp-table">
          <thead>
            <tr>
              <th class="col-code">{isRu ? 'Сокр.' : 'Abbrev.'}</th>
              <th>{isRu ? 'Расшифровка' : 'Meaning'}</th>
            </tr>
          </thead>
          <tbody>
            {#each abbreviations as row}
              <tr>
                <td class="col-code"><code>{row.code}</code></td>
                <td>{row.label}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  {#if q && wordTypes.length + usages.length + grammarCodes.length + caseTags.length + abbreviations.length === 0}
    <p class="hp-empty">{t('help.noMatches')}</p>
  {/if}
</div>

<style>
  .help-panel {
    width: 100%;
    font-family: inherit;
    font-size: var(--fs-base);
    padding-bottom: 1.5rem;
    color: var(--text);
  }
  .hp-header {
    padding: 0.25rem 0 0.6rem;
    border-bottom: 1px solid var(--border);
    margin-bottom: 0;
  }
  .hp-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .hp-title-wrap {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--gold);
  }
  .hp-title-wrap h2 {
    font-size: var(--fs-lg);
    font-weight: 600;
    color: var(--gold);
  }
  .hp-header-right {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
    flex: 1 1 260px;
    justify-content: flex-end;
    min-width: 0;
  }
  .hp-filter {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    max-width: 340px;
    min-width: 0;
  }
  .hp-filter-input {
    font-family: inherit;
    background: var(--surf);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    color: var(--text);
    padding: 0.28rem 1.5rem 0.28rem 0.55rem;
    font-size: var(--fs-base);
    width: 100%;
    min-width: 0;
  }
  .hp-filter-input:focus-visible {
    outline: none;
    border-color: var(--gold-d);
    box-shadow: var(--focus-ring);
  }
  .hp-filter-clear {
    font-family: inherit;
    position: absolute;
    right: 0.3rem;
    background: none;
    border: none;
    color: var(--text2);
    cursor: pointer;
    font-size: var(--fs-md);
    line-height: 1;
  }

  /* ── Flat Hairline Accordions ── */
  .hp-acc {
    border: none;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
    background: transparent;
    margin-bottom: 0;
  }
  .hp-acc-head {
    font-family: inherit;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0.25rem;
    background: transparent;
    border: none;
    border-radius: var(--r-sm);
    color: var(--gold);
    font-size: var(--fs-md);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    transition: background 0.14s;
  }
  .hp-acc-head:hover {
    background: var(--surf2);
  }
  .hp-acc-title {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .hp-acc-cnt {
    display: inline-flex;
    align-items: center;
    height: 18px;
    font-size: var(--fs-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--text2);
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-sm);
    padding: 0 6px;
  }
  .hp-acc-chev {
    color: var(--text2);
    font-size: var(--fs-xs);
    transition: transform 0.14s;
    transform: rotate(-90deg);
  }
  .hp-acc-chev.open {
    transform: rotate(0deg);
  }
  .hp-acc-body {
    padding: 0.25rem 0.25rem 0.85rem;
    border-top: none;
  }

  .hp-lead {
    font-size: var(--fs-base);
    color: var(--text2);
    margin-bottom: 0.55rem;
    line-height: 1.5;
  }

  /* ── Real Word Card Preview (mirrors WordDetail.svelte) ── */
  .hp-word-card {
    background: var(--surf);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.75rem 0.85rem;
    margin-bottom: 0.8rem;
  }
  .hp-word-card .wd-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    margin-bottom: 0.5rem;
  }
  .hp-word-card .wd-name {
    font-size: var(--fs-xl);
    font-weight: 700;
    color: var(--text);
    line-height: 1.2;
  }
  .hp-word-card .wd-badges {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    align-items: center;
    padding-top: 0.15rem;
  }
  .hp-word-card .af-chip {
    display: inline-flex;
    align-items: center;
    font-family: inherit;
    font-size: var(--fs-xs);
    color: var(--green);
    background: var(--green-g);
    border: 1px solid var(--green-d);
    border-radius: var(--r-sm);
    padding: 2px 7px;
  }
  .hp-word-card .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin-bottom: var(--sp-2);
  }
  .hp-word-card .meta-chip {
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
    .hp-word-card .meta-chip {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      padding: 0.34rem 0.55rem;
    }
  }
  .hp-word-card .origin-box {
    display: flex;
    flex-direction: column;
    gap: var(--gap-xs);
    background: var(--surf2);
    border: 1px solid var(--border);
    border-left: 2px solid var(--border3);
    border-radius: var(--r-md);
    padding: 0.4rem 0.7rem;
    margin-bottom: 0.55rem;
  }
  .hp-word-card .origin-text {
    font-size: var(--fs-sm);
    color: var(--text2);
    font-style: italic;
    line-height: 1.45;
  }
  .hp-word-card .origin-segs {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
  }
  .hp-word-card .origin-seg {
    color: var(--text2);
  }
  .hp-word-card .origin-seg-active {
    color: var(--gold);
  }
  .hp-word-card .origin-sep {
    color: var(--text3);
    font-style: normal;
    white-space: pre;
  }
  .hp-word-card .sec-row.no-rule {
    border-bottom: none;
  }
  .hp-word-card .sec-row-defs {
    gap: var(--sp-2);
  }
  .hp-word-card .sec-toggle {
    display: flex;
    align-items: center;
    gap: var(--gap-sm);
    flex: 1;
    min-width: 0;
  }
  .hp-word-card .sec-toggle::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
    order: 1;
  }
  .hp-word-card .sec-tail {
    display: inline-flex;
    align-items: center;
    gap: var(--gap-sm);
    flex-shrink: 0;
  }
  .hp-word-card .def-lang-bar {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    flex-shrink: 0;
  }
  .hp-word-card .def-lang-btn {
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
    line-height: 1;
    color: var(--gold);
    background: var(--gold-g);
    border: 1px solid var(--gold-d);
  }
  .hp-word-card .sec-cnt {
    order: 2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    min-width: 20px;
    font-size: var(--fs-label);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1;
    padding: 0 6px;
    border-radius: var(--r-sm);
    background: var(--surf2);
    color: var(--text2);
    border: 1px solid var(--border);
    flex-shrink: 0;
  }
  .hp-word-card .sec-arrow {
    order: 3;
    font-size: var(--fs-md);
    color: var(--text3);
    flex-shrink: 0;
    transform: rotate(90deg);
    display: inline-block;
    line-height: 1;
  }
  .hp-word-card .sec-arrow.open {
    transform: rotate(-90deg);
  }
  .hp-word-card .def-lang-hdr {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text3);
    margin: 0.45rem 0 0.1rem;
  }
  .hp-word-card .def-list {
    list-style: decimal;
    padding-left: 1.5rem;
    margin-top: 0.1rem;
  }
  .hp-word-card .def-item {
    padding: 0.25rem 0 0.3rem 0.15rem;
    border-bottom: 1px solid var(--border);
  }
  .hp-word-card .def-item:last-child {
    border-bottom: none;
  }
  .hp-word-card .def-head {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-bottom: 0.1rem;
    min-height: 20px;
  }
  .hp-word-card .def-usage {
    font-size: var(--fs-sm);
    color: var(--gold);
    font-weight: 600;
  }
  .hp-word-card .def-grammar {
    font-size: var(--fs-sm);
    color: var(--teal);
  }
  .hp-word-card .def-tags {
    font-size: var(--fs-xs);
    color: var(--text3);
  }
  .hp-word-card .def-body {
    font-size: var(--fs-base);
    line-height: 1.5;
    color: var(--text);
  }
  .hp-rel {
    margin-top: 0.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .hp-rel-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .hp-rel-chip {
    font-family: inherit;
    font-size: var(--fs-xs);
    color: var(--text2);
    background: var(--surf2);
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    padding: 2px 7px;
  }

  .hp-grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.75rem 1.25rem;
  }
  .hp-card {
    background: transparent;
    border: none;
    border-radius: 0;
    padding: 0.2rem 0;
    font-size: var(--fs-base);
    line-height: 1.5;
  }
  .hp-card h4 {
    font-size: var(--fs-base);
    color: var(--gold);
    margin-bottom: 0.35rem;
  }
  .hp-card ul {
    padding-left: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    color: var(--text2);
  }
  .hp-card li strong {
    color: var(--text);
  }
  .hp-table-wrap {
    overflow-x: auto;
  }
  .hp-table {
    width: 100%;
    table-layout: auto;
    font-size: var(--fs-base);
  }
  .hp-table th,
  .hp-table td {
    word-break: normal;
    overflow-wrap: normal;
  }
  .hp-table .col-code {
    width: 1%;
    white-space: nowrap;
  }
  .hp-table .col-tight {
    width: 1%;
    white-space: nowrap;
  }
  .hp-table .col-pred {
    width: 22%;
  }
  .hp-table .col-role {
    width: auto;
  }
  .hp-table code {
    font-family: inherit;
    color: var(--teal);
    font-size: var(--fs-base);
  }
  .hp-empty {
    color: var(--text2);
    font-size: var(--fs-base);
    font-style: italic;
    margin-top: 0.4rem;
  }
  @media (max-width: 640px) {
    .hp-filter-input,
    .hp-filter {
      width: 100%;
    }
    .hp-table .col-code {
      width: auto;
    }
  }
</style>
