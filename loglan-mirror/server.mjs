import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const UPSTREAM_ORIGIN = (process.env.UPSTREAM_ORIGIN || 'https://www.loglan.org').replace(
  /\/+$/,
  ''
);
const UPSTREAM_HOST = new URL(UPSTREAM_ORIGIN).host;
const CACHE_TTL_HTML_MS = Number(process.env.CACHE_TTL_HTML_MS || 15 * 60 * 1000);
const CACHE_TTL_ASSET_MS = Number(process.env.CACHE_TTL_ASSET_MS || 60 * 60 * 1000);
const MAX_CACHE_BYTES = Number(process.env.MAX_CACHE_BYTES || 64 * 1024 * 1024);
const MAX_CACHE_ITEM_BYTES = Number(process.env.MAX_CACHE_ITEM_BYTES || 8 * 1024 * 1024);
const REQUEST_TIMEOUT_MS = 20000;

const THEME_CSS = fs.readFileSync(path.join(__dirname, 'theme.css'), 'utf8');
const THEME_JS = fs.readFileSync(path.join(__dirname, 'theme.js'), 'utf8');

const INLINE_THEME_INIT = `<script>(function(){try{var t=localStorage.getItem('lm-theme');document.documentElement.setAttribute('data-theme',t==='light'?'light':'dark');}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();</script>`;

// Simple in-memory LRU cache bounded by total bytes
const cache = new Map();
let cacheBytes = 0;

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheBytes -= entry.size;
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry;
}

function cacheSet(key, entry) {
  if (entry.size > MAX_CACHE_ITEM_BYTES) return;
  const existing = cache.get(key);
  if (existing) {
    cacheBytes -= existing.size;
    cache.delete(key);
  }
  while (cacheBytes + entry.size > MAX_CACHE_BYTES && cache.size > 0) {
    const oldestKey = cache.keys().next().value;
    const oldest = cache.get(oldestKey);
    cacheBytes -= oldest.size;
    cache.delete(oldestKey);
  }
  cache.set(key, entry);
  cacheBytes += entry.size;
}

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function rewriteUpstreamUrls(html) {
  return html.replace(
    /(href|src|action|data|cite)=("|\')https?:\/\/(?:www\.)?loglan\.org(\/[^"\']*)?("|\')/gi,
    (_, attr, q1, p, q2) => `${attr}=${q1}${p || '/'}${q2}`
  );
}

function stripLegacyPresentation(html) {
  // Remove upstream inline <style> blocks and linked CSS so our design system owns the look
  let out = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  out = out.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*\/?>/gi, '');
  // Remove legacy color/background attributes on body/table/td/th/tr
  out = out.replace(
    /\s(?:bgcolor|text|link|vlink|alink|background)=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );
  return out;
}

function buildTopbar(reqPath) {
  const originalUrl = `${UPSTREAM_ORIGIN}${reqPath}`;
  return `<header class="lm-topbar" role="banner">
  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
    <button type="button" id="lm-menu-toggle" class="lm-btn lm-btn-icon lm-btn-menu" aria-label="Toggle navigation" title="Toggle navigation">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
    </button>
    <a class="lm-brand" href="/">
      <span class="lm-brand-title">LOGLAN.ORG</span>
      <span class="lm-badge">MIRROR</span>
    </a>
  </div>
  <nav class="lm-actions" aria-label="Mirror controls">
    <a class="lm-btn" href="/" title="Mirror Home">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>
      <span class="lm-btn-label">Index</span>
    </a>
    <a class="lm-btn lm-btn-au" href="${escapeAttr(originalUrl)}" target="_blank" rel="noopener noreferrer" title="Open original page on www.loglan.org">
      <span class="lm-btn-label">Original</span>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
    </a>
    <button type="button" id="lm-theme-toggle" class="lm-btn lm-btn-icon" aria-label="Switch theme" title="Switch theme"></button>
  </nav>
</header>
<div id="lm-nav-backdrop" class="lm-nav-backdrop" aria-hidden="true"></div>`;
}

function buildFooter(reqPath) {
  const originalUrl = `${UPSTREAM_ORIGIN}${reqPath}`;
  return `<footer class="lm-footer">
  <div class="lm-footer-inner">
    <span>Unofficial reading mirror of <a href="${escapeAttr(originalUrl)}" target="_blank" rel="noopener noreferrer">${escapeAttr(UPSTREAM_HOST)}${escapeAttr(reqPath)}</a> &middot; Styled with LOD Manager design system.</span>
    <span><a href="#top" onclick="window.scrollTo({top:0,behavior:'smooth'});return false;">&uarr; Back to top</a></span>
  </div>
</footer>`;
}

function transformHtml(rawHtml, reqPath) {
  let html = rewriteUpstreamUrls(rawHtml);
  html = stripLegacyPresentation(html);

  const headInject = [
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="robots" content="noindex, nofollow" />',
    '<link rel="preconnect" href="https://fonts.googleapis.com" />',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto+Mono:wght@400;500;700&family=Roboto+Slab:wght@400;600;700&family=Roboto:ital,wght@0,400;0,500;0,700;1,400&display=swap" />',
    '<link rel="stylesheet" href="/_mirror/theme.css?v=6" />',
    INLINE_THEME_INIT,
    '<script src="/_mirror/theme.js" defer></script>',
  ].join('\n');

  // Remove existing viewport/robots metas to avoid duplicates
  html = html.replace(/<meta\b[^>]*name=["']?(?:viewport|robots)["']?[^>]*\/?>/gi, '');

  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${headInject}\n</head>`);
  } else {
    html = `<!DOCTYPE html><html lang="en"><head>${headInject}</head><body>${html}</body></html>`;
  }

  const topbar = buildTopbar(reqPath);
  const footer = buildFooter(reqPath);

  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
  if (bodyMatch) {
    const inner = bodyMatch[1];
    const hasWrapper = /id=["']wrapper["']/i.test(inner);
    const wrappedInner = hasWrapper ? inner : `<article class="lm-article">${inner}</article>`;
    const newBody = `<body>\n${topbar}\n<main class="lm-main" id="top">\n${wrappedInner}\n</main>\n${footer}\n</body>`;
    html = html.replace(/<body\b[^>]*>[\s\S]*<\/body>/i, newBody);
  } else {
    html = `${topbar}\n<main class="lm-main" id="top"><article class="lm-article">${html}</article></main>\n${footer}`;
  }

  return html;
}

function fetchUpstream(urlStr, method = 'GET') {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      url,
      {
        method,
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          Host: url.host,
          'User-Agent': 'LoglanMirror/1.0 (+https://site.logli.rutma.top)',
          'Accept-Encoding': 'identity',
          Accept: '*/*',
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 502,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Upstream request timed out'));
    });
    req.on('error', reject);
    req.end();
  });
}

function sendErrorPage(res, status, message, reqPath) {
  const html = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Error ${status} — Loglan Mirror</title>
  <link rel="stylesheet" href="/_mirror/theme.css" />
  ${INLINE_THEME_INIT}
  <script src="/_mirror/theme.js" defer></script>
</head>
<body>
  ${buildTopbar(reqPath)}
  <main class="lm-main" id="top">
    <article class="lm-article">
      <h1>HTTP ${status}</h1>
      <p>${escapeAttr(message)}</p>
      <p><a href="/">Return to index</a> &middot; <a href="${escapeAttr(UPSTREAM_ORIGIN + reqPath)}" target="_blank" rel="noopener noreferrer">Open on www.loglan.org</a></p>
    </article>
  </main>
  ${buildFooter(reqPath)}
</body>
</html>`;
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Robots-Tag': 'noindex, nofollow',
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

const server = http.createServer(async (req, res) => {
  const method = req.method === 'HEAD' ? 'HEAD' : req.method === 'GET' ? 'GET' : null;
  if (!method) {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = reqUrl.pathname;
  const pathWithSearch = reqUrl.pathname + reqUrl.search;

  // Built-in mirror endpoints
  if (pathname === '/_mirror/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        ok: true,
        upstream: UPSTREAM_ORIGIN,
        cacheItems: cache.size,
        cacheBytes,
      })
    );
    return;
  }

  if (pathname === '/robots.txt') {
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    });
    res.end('User-agent: *\nDisallow: /\n');
    return;
  }

  if (pathname === '/_mirror/theme.css') {
    res.writeHead(200, {
      'Content-Type': 'text/css; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    res.end(method === 'HEAD' ? undefined : THEME_CSS);
    return;
  }

  if (pathname === '/_mirror/theme.js') {
    res.writeHead(200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    res.end(method === 'HEAD' ? undefined : THEME_JS);
    return;
  }

  // Check cache (GET only)
  const cacheKey = pathWithSearch;
  if (method === 'GET') {
    const cached = cacheGet(cacheKey);
    if (cached) {
      res.writeHead(cached.statusCode, { ...cached.headers, 'X-Mirror-Cache': 'HIT' });
      res.end(cached.body);
      return;
    }
  }

  try {
    const upstreamUrl = `${UPSTREAM_ORIGIN}${pathWithSearch}`;
    const upstream = await fetchUpstream(upstreamUrl, method);

    const contentType = String(upstream.headers['content-type'] || '');
    const outHeaders = {
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Mirror-Cache': 'MISS',
    };

    if (upstream.headers['location']) {
      const loc = String(upstream.headers['location']).replace(
        /^https?:\/\/(?:www\.)?loglan\.org/i,
        ''
      );
      outHeaders['Location'] = loc || '/';
    }

    if (contentType) {
      outHeaders['Content-Type'] = contentType;
    }

    const isHtml =
      upstream.statusCode >= 200 &&
      upstream.statusCode < 400 &&
      /(?:text\/html|application\/xhtml\+xml)/i.test(contentType);

    if (method === 'HEAD') {
      res.writeHead(upstream.statusCode, outHeaders);
      res.end();
      return;
    }

    let body = upstream.body;
    let ttl = CACHE_TTL_ASSET_MS;

    if (isHtml) {
      const charsetMatch = contentType.match(/charset=([^\s;]+)/i);
      const charset = charsetMatch ? charsetMatch[1].toLowerCase() : 'utf-8';
      let decoder;
      try {
        decoder = new TextDecoder(charset);
      } catch {
        decoder = new TextDecoder('utf-8');
      }
      const decoded = decoder.decode(body);
      const transformed = transformHtml(decoded, pathWithSearch);
      body = Buffer.from(transformed, 'utf8');
      outHeaders['Content-Type'] = 'text/html; charset=utf-8';
      outHeaders['Cache-Control'] = 'public, max-age=300';
      ttl = CACHE_TTL_HTML_MS;
    } else {
      outHeaders['Cache-Control'] = 'public, max-age=3600';
    }

    outHeaders['Content-Length'] = String(body.length);

    if (upstream.statusCode === 200) {
      const storedHeaders = { ...outHeaders };
      delete storedHeaders['X-Mirror-Cache'];
      cacheSet(cacheKey, {
        statusCode: upstream.statusCode,
        headers: storedHeaders,
        body,
        size: body.length,
        expiresAt: Date.now() + ttl,
      });
    }

    res.writeHead(upstream.statusCode, outHeaders);
    res.end(body);
  } catch (err) {
    console.error(`[mirror] Error fetching ${pathWithSearch}:`, err?.message || err);
    sendErrorPage(
      res,
      502,
      `Could not reach ${UPSTREAM_ORIGIN}: ${err?.message || 'Unknown error'}`,
      pathWithSearch
    );
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.warn(`loglan-mirror listening on :${PORT} -> ${UPSTREAM_ORIGIN}`);
});
