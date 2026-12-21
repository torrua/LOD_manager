import exportTemplate from './export-template.html?raw';

export interface ExportWordRow {
  id: number;
  name: string;
  type_name: string | null;
  source: string | null;
  year: string | null;
  rank: string | null;
  match_: string | null;
  origin: string | null;
  origin_x: string | null;
  notes: string | null;
  affixes?: string[] | undefined;
  used_in?: string[] | undefined;
}

export interface ExportDefRow {
  word_id: number;
  position: number;
  grammar: string | null;
  usage: string | null;
  body: string;
  tags: string | null;
  language?: string | null | undefined;
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtBody(s: string): string {
  const normalized = esc(s)
    .replace(/--/g, '\u2014')
    .replace(/ % /g, ' \u2014 ')
    .replace(/% /g, '\u2014 ');
  return normalized
    .replace(/\{([^}]*)\}/g, '<span class="br">$1</span>')
    .replace(/\u00AB([^\u00BB]*)\u00BB/g, '<em class="kw">$1</em>');
}

/**
 * Generates standalone HTML dictionary markup using the shared SSOT template.
 */
export function buildHtmlDictionary(
  words: ExportWordRow[],
  defsByWord: Map<number, ExportDefRow[]>,
  eventName: string | null,
  language: string | null = null
): string {
  const letters = Array.from(
    new Set(words.map((w) => w.name.charAt(0).toUpperCase()).filter((c) => c.length > 0))
  ).sort();

  const langNorm =
    language && language.trim() && language.trim().toLowerCase() !== 'all'
      ? language.trim().toLowerCase()
      : null;

  const title = eventName ? `LOD — ${esc(eventName)}` : 'Loglan Online Dictionary';
  let eventFilter = '';
  if (eventName && langNorm) {
    eventFilter = `<div class="event-filter">${esc(`Event: ${eventName} · ${langNorm.toUpperCase()}`)}</div>\n`;
  } else if (eventName) {
    eventFilter = `<div class="event-filter">${esc(`Event: ${eventName}`)}</div>\n`;
  } else if (langNorm) {
    eventFilter = `<div class="event-filter">${esc(`Language: ${langNorm.toUpperCase()}`)}</div>\n`;
  }
  const alphaLinks = letters.map((c) => `<a href="#L${c}">${c}</a>\n`).join('');

  const entries: string[] = [];
  let curLetter = '';
  for (const w of words) {
    const first = (w.name.charAt(0) || '?').toUpperCase();
    if (first !== curLetter) {
      if (curLetter !== '') {
        entries.push('</div></div>\n');
      }
      curLetter = first;
      entries.push(
        `<div class="letter-section" id="L${first}">\n<div class="letter-head">${first}</div>\n<div>\n`
      );
    }

    entries.push(`<div class="entry" data-name="${esc(w.name.toLowerCase())}">\n`);
    const affixBadges = (w.affixes ?? [])
      .map((a) => ` <span class="affix">${esc(a)}</span>`)
      .join('');
    entries.push(`<div class="entry-name">${esc(w.name)}${affixBadges}</div>\n`);

    const meta: string[] = [];
    if (w.origin) {
      const oxPart = w.origin_x ? ` = ${esc(w.origin_x)}` : '';
      meta.push(`<span class="origin">&lt;${esc(w.origin)}${oxPart}&gt;</span>`);
    }
    if (w.match_) meta.push(esc(w.match_));
    if (w.type_name) meta.push(esc(w.type_name));
    if (w.source) meta.push(esc(w.source));
    if (w.year) meta.push(esc(w.year));
    if (w.rank) meta.push(esc(w.rank));
    if (meta.length > 0) {
      entries.push(`<div class="entry-meta">${meta.join(' · ')}</div>\n`);
    }

    if (w.notes) {
      entries.push(`<div class="entry-notes">${esc(w.notes)}</div>\n`);
    }

    const defs = defsByWord.get(w.id);
    if (defs && defs.length > 0) {
      entries.push('<div class="defs">\n');
      for (const d of defs) {
        entries.push('<div class="def">');
        if (d.usage) {
          const u2 = d.usage.replace(/%/g, esc(w.name));
          entries.push(`<span class="usage">${esc(u2)} </span>`);
        }
        if (d.grammar) {
          entries.push(`<span class="grammar">(${esc(d.grammar)})</span> `);
        }
        entries.push(fmtBody(d.body));
        if (d.tags) {
          entries.push(` <span class="tags">[${esc(d.tags)}]</span>`);
        }
        entries.push('</div>\n');
      }
      entries.push('</div>\n');
    }

    if (w.used_in && w.used_in.length > 0) {
      const links = w.used_in
        .map((u) => {
          const eu = esc(u);
          const je = esc(u.toLowerCase());
          return `<a href="#" onclick="var s=document.getElementById('lod-search');s['value']='${je}';doSearch('${je}');return false">${eu}</a>`;
        })
        .join('; ');
      entries.push(`<div class="used-in">Used in: ${links}</div>\n`);
    }

    entries.push('</div>\n');
  }

  if (curLetter !== '') {
    entries.push('</div></div>\n');
  }

  return exportTemplate
    .replace('{{TITLE}}', () => title)
    .replace('{{EVENT_FILTER}}', () => eventFilter)
    .replace('{{ALPHA_LINKS}}', () => alphaLinks)
    .replace('{{ENTRIES}}', () => entries.join(''));
}
