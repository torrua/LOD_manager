<!-- eslint-disable svelte/no-at-html-tags -->
<script lang="ts">
  import { app, selectWord } from '../store.svelte';
  import { esc } from '../text';
  import { t as tr } from '../i18n/index.svelte';

  /**
   * Format snippet text for E→L search results:
   * - Truncate long raw LIKE bodies around the first query match before HTML conversion
   * - Apply LOD punctuation (-- → —, ... → …, % → —)
   * - Strip `{word}` braces and style as a plain word (not a link)
   * - Style DB `«keyword»` markers separately from FTS `\x01...\x02` match highlights
   */
  function renderSnippet(raw: string, query: string): string {
    if (!raw) return '';
    let src = raw;
    const qTrim = query.trim();

    // If raw text is long and has no FTS markers (\uE001), center window on first query match
    if (!src.includes('\uE001') && src.length > 140 && qTrim) {
      const idx = src.toLowerCase().indexOf(qTrim.toLowerCase());
      if (idx > 40) {
        const start = Math.max(0, idx - 35);
        src = `…${src.slice(start, start + 140)}…`;
      } else {
        src = `${src.slice(0, 140)}…`;
      }
    }

    let t = esc(src)
      .replace(/--/g, '\u2014')
      .replace(/\.\.\.\./g, '\u2026.')
      .replace(/\.\.\./g, '\u2026')
      .replace(/\s%/g, ' \u2014')
      .replace(/^%/, '\u2014')
      // {word} → plain styled word without curly braces or link
      .replace(/\{([^}]+)\}/g, '<span class="el-xref">$1</span>')
      // «keyword» from DB → teal italic span
      .replace(/[«\u00ab]([^\u00bb»]+)[»\u00bb]/g, '<span class="el-kw">$1</span>')
      // FTS5 snippet match markers (\uE001...\uE002) → <mark>
      .replace(/\uE001([^\uE002]+)\uE002/g, '<mark>$1</mark>');

    // If no FTS <mark> yet (LIKE mode), highlight query only in text nodes (outside HTML tags)
    if (!t.includes('<mark>') && qTrim) {
      const qEsc = qTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(${qEsc})`, 'gi');
      t = t
        .split(/(<[^>]+>)/g)
        .map((part) => (part.startsWith('<') ? part : part.replace(re, '<mark>$1</mark>')))
        .join('');
    }
    return t;
  }

  const results = $derived(app.elResults);
  const hasMore = $derived(results.length >= 300);

  function handleSelect(wordId: number) {
    selectWord(wordId);
    // Removed auto-scroll - let user control position
  }
</script>

<div class="el-root">
  {#if app.elSearching}
    <div class="el-status">{tr('el.searching')}</div>
  {:else if app.elQuery.trim() && results.length === 0}
    {const parts = $derived(tr('el.noResults', { query: '\u0000' }).split('\u0000'))}
    <div class="el-status empty">{parts[0]}<span>{app.elQuery}</span>{parts[1] ?? ''}</div>
  {:else if results.length > 0}
    {#each results as r (r.word_id)}
      <div
        class={['el-row', { on: app.curWord?.id === r.word_id }]}
        role="button"
        tabindex="0"
        onclick={() => handleSelect(r.word_id)}
        onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSelect(r.word_id)}
      >
        <div class="el-top">
          <span class="el-name">{r.word_name}</span>
          {#if app.prefs.elShowDetails}
            {#if app.prefs.elShowType && r.type_name}
              <span class="el-type">{r.type_name}</span>
            {/if}
            {#if r.language && (app.availableDefLangs.length > 1 || app.prefs.defLangs.length !== 1)}
              <span class="el-lang">{r.language.toUpperCase()}</span>
            {/if}
            {#if app.prefs.elShowGrammar && r.grammar}
              <span class="el-gram">({r.grammar})</span>
            {/if}
            {#if app.prefs.elShowCount && r.match_count > 1}
              <span class="el-cnt">{r.match_count}×</span>
            {/if}
          {/if}
        </div>

        {#if app.prefs.elShowDetails && app.prefs.elShowSnippet && r.snippet}
          <div class="el-snip">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            {@html renderSnippet(r.snippet, app.elQuery)}
          </div>
        {/if}
      </div>
    {/each}

    {#if hasMore}
      <div class="el-more">{tr('el.moreResults')}</div>
    {/if}
  {/if}
</div>

<style>
  .el-root {
    display: flex;
    flex-direction: column;
    padding: 0.1rem 0;
  }
  .el-status {
    padding: 1.2rem 0.5rem;
    font-size: var(--fs-sm);
    color: var(--sb-text2);
    text-align: center;
  }
  .el-status.empty span {
    color: var(--gold);
  }

  .el-row {
    padding: 0.32rem 0.48rem 0.28rem 0.42rem;
    border-left: 2px solid transparent;
    cursor: pointer;
    transition:
      background 100ms,
      border-color 100ms;
    -webkit-tap-highlight-color: transparent;
  }
  .el-row:hover {
    background: var(--sb-hover);
  }
  .el-row.on {
    background: var(--gold-g);
    border-left-color: var(--gold);
  }

  .el-top {
    display: flex;
    align-items: baseline;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-bottom: 0.1rem;
  }
  .el-name {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--sb-text);
  }
  .el-row.on .el-name {
    color: var(--gold);
  }
  .el-type {
    font-size: var(--fs-label);
    color: var(--sb-text2);
    background: var(--surf2);
    padding: 1px 4px;
    border-radius: 2px;
  }
  .el-lang {
    font-size: var(--fs-label);
    color: var(--teal);
    border: 1px solid var(--border);
    padding: 0 3px;
    border-radius: var(--r-sm);
    font-weight: 600;
  }
  .el-gram {
    font-size: var(--fs-label);
    color: var(--teal);
  }
  .el-cnt {
    font-size: var(--fs-label);
    color: var(--blue);
    background: var(--blue-g);
    border: 1px solid var(--blue-d);
    padding: 0 3px;
    border-radius: 2px;
    margin-left: auto;
  }

  .el-snip {
    font-size: var(--fs-xs);
    color: var(--sb-text2);
    line-height: 1.5;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    line-clamp: 2;
  }
  /* highlighted match & DB formatting */
  :global(.el-snip mark) {
    background: transparent;
    color: var(--teal);
    font-weight: 600;
    font-style: italic;
  }
  :global(.el-snip .el-kw) {
    color: var(--teal);
    font-style: italic;
  }
  :global(.el-snip .el-xref) {
    color: var(--sb-text);
  }

  .el-more {
    font-size: var(--fs-xs);
    color: var(--sb-text2);
    padding: 0.5rem 0.5rem 0.8rem;
    text-align: center;
    border-top: 1px solid var(--sb-border);
  }

  @media (max-width: 640px) {
    .el-row {
      padding: 0.4rem 0.5rem;
    }
    .el-name {
      font-size: var(--fs-md);
    }
    .el-snip {
      font-size: var(--fs-sm);
    }
  }
</style>
