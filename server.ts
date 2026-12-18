import 'dotenv/config';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as cheerio from 'cheerio';
import express, {type Request, type Response} from 'express';
import {createServer as createViteServer} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 15000;
const MAX_RESPONSE_BYTES = 12 * 1024 * 1024; // 12 MB cap

const STRIPPED_RESPONSE_HEADERS = new Set([
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
  'strict-transport-security',
  'x-content-type-options',
  'set-cookie',
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
]);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr4(ip: string, base: string, prefix: number): boolean {
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

function isPrivateOrReservedIPv4(ip: string): boolean {
  return (
    inCidr4(ip, '0.0.0.0', 8) ||
    inCidr4(ip, '10.0.0.0', 8) ||
    inCidr4(ip, '100.64.0.0', 10) ||
    inCidr4(ip, '127.0.0.0', 8) ||
    inCidr4(ip, '169.254.0.0', 16) ||
    inCidr4(ip, '172.16.0.0', 12) ||
    inCidr4(ip, '192.0.0.0', 24) ||
    inCidr4(ip, '192.0.2.0', 24) ||
    inCidr4(ip, '192.168.0.0', 16) ||
    inCidr4(ip, '198.18.0.0', 15) ||
    inCidr4(ip, '198.51.100.0', 24) ||
    inCidr4(ip, '203.0.113.0', 24) ||
    inCidr4(ip, '224.0.0.0', 4) ||
    inCidr4(ip, '240.0.0.0', 4)
  );
}

function isPrivateOrReservedIP(rawIp: string): boolean {
  const ip = rawIp.toLowerCase();
  if (net.isIPv4(ip)) {
    return isPrivateOrReservedIPv4(ip);
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) {
        return isPrivateOrReservedIPv4(mapped);
      }
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    const firstHex = ip.split(':')[0] || '';
    const firstVal = parseInt(firstHex, 16);
    if (!Number.isNaN(firstVal)) {
      if ((firstVal & 0xfe00) === 0xfc00) return true;
      if ((firstVal & 0xffc0) === 0xfe80) return true;
      if ((firstVal & 0xff00) === 0xff00) return true;
    }
    return false;
  }
  return true;
}

async function validateTargetUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format. Please include a valid domain or web address.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS web addresses are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not permitted.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Access to local or internal network hosts is blocked.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIP(hostname)) {
      throw new Error('Access to private or reserved IP ranges is blocked.');
    }
    return parsed;
  }

  let records: Array<{address: string; family: number}>;
  try {
    records = await dns.lookup(hostname, {all: true});
  } catch {
    throw new Error(`Could not resolve domain "${hostname}". Check the spelling and try again.`);
  }

  if (!records || records.length === 0) {
    throw new Error(`Domain "${hostname}" did not return any network addresses.`);
  }

  for (const record of records) {
    if (isPrivateOrReservedIP(record.address)) {
      throw new Error('Target domain resolves to a private or restricted network address.');
    }
  }

  return parsed;
}

interface RedirectHop {
  url: string;
  status: number;
}

interface SafeFetchResult {
  response: globalThis.Response;
  finalUrl: URL;
  redirectChain: RedirectHop[];
  latencyMs: number;
}

async function fetchWithSafeRedirects(
  rawUrl: string,
  method: string,
  clientHeaders: Record<string, string>,
  body?: Buffer,
): Promise<SafeFetchResult> {
  const start = Date.now();
  let currentUrl = await validateTargetUrl(rawUrl);
  let currentMethod = method.toUpperCase();
  let currentBody = body;
  const redirectChain: RedirectHop[] = [];

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(currentUrl.toString(), {
      method: currentMethod,
      headers: clientHeaders,
      body: currentMethod !== 'GET' && currentMethod !== 'HEAD' && currentBody ? new Uint8Array(currentBody) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 308
    ) {
      const location = response.headers.get('location');
      if (!location) {
        return {
          response,
          finalUrl: currentUrl,
          redirectChain,
          latencyMs: Date.now() - start,
        };
      }
      redirectChain.push({url: currentUrl.toString(), status: response.status});
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await validateTargetUrl(nextRaw);
      if (response.status === 303 || ((response.status === 301 || response.status === 302) && currentMethod === 'POST')) {
        currentMethod = 'GET';
        currentBody = undefined;
      }
      continue;
    }

    return {
      response,
      finalUrl: currentUrl,
      redirectChain,
      latencyMs: Date.now() - start,
    };
  }

  throw new Error('Too many redirects while loading the requested site.');
}

function buildProxyPath(targetUrl: string, mode: string, blockScripts: boolean): string {
  const params = new URLSearchParams();
  params.set('url', targetUrl);
  if (mode === 'reader') {
    params.set('mode', 'reader');
  }
  if (blockScripts) {
    params.set('blockScripts', '1');
  }
  return `/api/proxy?${params.toString()}`;
}

function resolveToProxy(rawRef: string | undefined, baseUrl: URL, mode: string, blockScripts: boolean): string | undefined {
  if (!rawRef) return rawRef;
  const trimmed = rawRef.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('/api/proxy')
  ) {
    return rawRef;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return rawRef;
    }
    return buildProxyPath(resolved.toString(), mode, blockScripts);
  } catch {
    return rawRef;
  }
}

function rewriteSrcset(srcset: string, baseUrl: URL, mode: string, blockScripts: boolean): string {
  return srcset
    .split(',')
    .map((entry) => {
      const parts = entry.trim().split(/\s+/);
      if (!parts[0]) return entry;
      const rewritten = resolveToProxy(parts[0], baseUrl, mode, blockScripts);
      if (parts.length > 1) {
        return `${rewritten} ${parts.slice(1).join(' ')}`;
      }
      return rewritten || entry;
    })
    .join(', ');
}

function rewriteCssText(css: string, baseUrl: URL, mode: string, blockScripts: boolean): string {
  // Rewrite @import "..." or @import '...'
  let out = css.replace(/@import\s+(["'])([^"']+)\1/gi, (_m, quote, urlPath) => {
    const proxied = resolveToProxy(urlPath, baseUrl, mode, blockScripts) || urlPath;
    return `@import ${quote}${proxied}${quote}`;
  });

  // Rewrite url(...)
  out = out.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (match, quote, urlPath) => {
    const trimmed = String(urlPath).trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('#') || trimmed.startsWith('/api/proxy')) {
      return match;
    }
    const proxied = resolveToProxy(trimmed, baseUrl, mode, blockScripts);
    if (!proxied) return match;
    return `url(${quote || '"'}${proxied}${quote || '"'})`;
  });

  return out;
}

function buildInjectedScript(targetUrl: string, mode: string, blockScripts: boolean): string {
  const safeTarget = JSON.stringify(targetUrl);
  const safeMode = JSON.stringify(mode);
  const safeBlock = JSON.stringify(blockScripts);

  return `<script data-aperture-proxy="true">
(function() {
  var TARGET_URL = ${safeTarget};
  var PROXY_MODE = ${safeMode};
  var BLOCK_SCRIPTS = ${safeBlock};

  function toProxyUrl(raw) {
    if (!raw || typeof raw !== 'string') return raw;
    var t = raw.trim();
    if (
      !t ||
      t.charAt(0) === '#' ||
      t.indexOf('data:') === 0 ||
      t.indexOf('blob:') === 0 ||
      t.indexOf('mailto:') === 0 ||
      t.indexOf('tel:') === 0 ||
      t.indexOf('javascript:') === 0 ||
      t.indexOf('/api/proxy') === 0 ||
      t.indexOf(window.location.origin + '/api/proxy') === 0
    ) {
      return raw;
    }
    try {
      var resolved = new URL(t, TARGET_URL);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return raw;
      var params = new URLSearchParams();
      params.set('url', resolved.toString());
      if (PROXY_MODE === 'reader') params.set('mode', 'reader');
      if (BLOCK_SCRIPTS) params.set('blockScripts', '1');
      return '/api/proxy?' + params.toString();
    } catch (e) {
      return raw;
    }
  }

  function unwrapProxyUrl(maybeProxied) {
    try {
      var u = new URL(maybeProxied, window.location.origin);
      if (u.pathname === '/api/proxy' && u.searchParams.get('url')) {
        return u.searchParams.get('url');
      }
    } catch (e) {}
    return maybeProxied;
  }

  function notifyParent(type, extra) {
    try {
      if (window.parent && window.parent !== window) {
        var payload = Object.assign({
          type: type,
          url: TARGET_URL,
          title: document.title || TARGET_URL
        }, extra || {});
        window.parent.postMessage(payload, window.location.origin);
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      notifyParent('aperture:loaded');
    });
  } else {
    notifyParent('aperture:loaded');
  }
  window.addEventListener('load', function() {
    notifyParent('aperture:loaded');
  });

  // Intercept dynamically added or SPA links
  document.addEventListener('click', function(ev) {
    var el = ev.target;
    while (el && el.tagName !== 'A') {
      el = el.parentElement;
    }
    if (!el) return;
    var href = el.getAttribute('href');
    if (!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0 || href.indexOf('mailto:') === 0) return;

    if (el.getAttribute('target') === '_blank') {
      el.setAttribute('target', '_self');
    }

    if (href.indexOf('/api/proxy') !== 0) {
      ev.preventDefault();
      var proxied = toProxyUrl(href);
      notifyParent('aperture:navigating', { url: unwrapProxyUrl(proxied) });
      window.location.href = proxied;
    } else {
      notifyParent('aperture:navigating', { url: unwrapProxyUrl(href) });
    }
  }, true);

  // Intercept form submissions so GET query params merge onto target URL instead of wiping /api/proxy?url=
  document.addEventListener('submit', function(ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    var rawAction = form.getAttribute('action') || TARGET_URL;
    var realAction = unwrapProxyUrl(rawAction);

    try {
      var actionUrl = new URL(realAction, TARGET_URL);
      if (method === 'GET') {
        ev.preventDefault();
        var fd = new FormData(form);
        fd.forEach(function(value, key) {
          if (typeof value === 'string') {
            actionUrl.searchParams.set(key, value);
          }
        });
        var nextTarget = actionUrl.toString();
        notifyParent('aperture:navigating', { url: nextTarget });
        window.location.href = toProxyUrl(nextTarget);
      } else {
        form.setAttribute('action', toProxyUrl(actionUrl.toString()));
      }
    } catch (e) {}
  }, true);

  // Keep popups inside the proxy viewport
  window.open = function(url) {
    if (url) {
      var proxied = toProxyUrl(url);
      notifyParent('aperture:navigating', { url: unwrapProxyUrl(proxied) });
      window.location.href = proxied;
    }
    return window;
  };

  // Route dynamic fetch requests through proxy
  if (window.fetch) {
    var origFetch = window.fetch.bind(window);
    window.fetch = function(input, init) {
      try {
        if (typeof input === 'string') {
          return origFetch(toProxyUrl(input), init);
        }
        if (input && typeof input.url === 'string') {
          var proxiedUrl = toProxyUrl(input.url);
          if (proxiedUrl !== input.url) {
            return origFetch(new Request(proxiedUrl, input), init);
          }
        }
      } catch (e) {}
      return origFetch(input, init);
    };
  }

  // Route XHR requests through proxy
  if (window.XMLHttpRequest) {
    var origOpen = window.XMLHttpRequest.prototype.open;
    window.XMLHttpRequest.prototype.open = function(method, url) {
      var args = Array.prototype.slice.call(arguments);
      if (typeof url === 'string') {
        args[1] = toProxyUrl(url);
      }
      return origOpen.apply(this, args);
    };
  }
})();
</script>`;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderProxyErrorHtml(targetUrl: string, message: string): string {
  const safeUrl = escapeHtml(targetUrl);
  const safeMsg = escapeHtml(message);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Unable to load page</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #09090b;
      color: #f4f4f5;
    }
    .card {
      max-width: 520px;
      width: 100%;
      background: #18181b;
      border: 1px solid #27272a;
      border-radius: 12px;
      padding: 28px;
    }
    h1 {
      margin: 0 0 8px 0;
      font-size: 18px;
      font-weight: 700;
    }
    .muted {
      margin: 0 0 18px 0;
      font-size: 14px;
      line-height: 1.5;
      color: #a1a1aa;
    }
    .url-box {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      padding: 10px 12px;
      background: #09090b;
      border: 1px solid #27272a;
      border-radius: 8px;
      word-break: break-all;
      color: #e4e4e7;
      margin-bottom: 18px;
    }
    button {
      background: #dc2626;
      color: #ffffff;
      border: none;
      border-radius: 8px;
      padding: 9px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #ef4444; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Connection Could Not Be Completed</h1>
    <p class="muted">${safeMsg}</p>
    <div class="url-box">${safeUrl}</div>
    <button onclick="window.location.reload()">Try Again</button>
  </div>
</body>
</html>`;
}

function rewriteHtmlDocument(
  html: string,
  finalUrl: URL,
  mode: string,
  blockScripts: boolean,
): string {
  const $ = cheerio.load(html);

  // Strip CSP and frame-blocking meta tags
  $('meta[http-equiv]').each((_idx, el) => {
    const val = ($(el).attr('http-equiv') || '').toLowerCase();
    if (
      val === 'content-security-policy' ||
      val === 'content-security-policy-report-only' ||
      val === 'x-frame-options'
    ) {
      $(el).remove();
    }
  });

  // Remove existing <base> tags so our proxy routing stays consistent
  $('base').remove();

  const shouldStripScripts = mode === 'reader' || blockScripts;

  if (shouldStripScripts) {
    $('script').remove();
    $('noscript').each((_idx, el) => {
      const content = $(el).html();
      if (content) {
        $(el).replaceWith(content);
      }
    });
  } else {
    $('script').each((_idx, el) => {
      $(el).removeAttr('integrity');
      $(el).removeAttr('nonce');
      const src = $(el).attr('src');
      if (src) {
        const proxied = resolveToProxy(src, finalUrl, mode, blockScripts);
        if (proxied) $(el).attr('src', proxied);
      }
    });
  }

  // Rewrite links
  $('a[href], area[href]').each((_idx, el) => {
    const href = $(el).attr('href');
    const proxied = resolveToProxy(href, finalUrl, mode, blockScripts);
    if (proxied) $(el).attr('href', proxied);
    if ($(el).attr('target') === '_blank') {
      $(el).attr('target', '_self');
    }
  });

  // Rewrite stylesheets and link icons
  $('link[href]').each((_idx, el) => {
    $(el).removeAttr('integrity');
    $(el).removeAttr('nonce');
    const href = $(el).attr('href');
    const proxied = resolveToProxy(href, finalUrl, mode, blockScripts);
    if (proxied) $(el).attr('href', proxied);
  });

  // Rewrite media & embedded sources
  const srcSelectors = [
    'img[src]',
    'video[src]',
    'audio[src]',
    'source[src]',
    'track[src]',
    'embed[src]',
    'iframe[src]',
  ];
  $(srcSelectors.join(', ')).each((_idx, el) => {
    const src = $(el).attr('src');
    const proxied = resolveToProxy(src, finalUrl, mode, blockScripts);
    if (proxied) $(el).attr('src', proxied);
  });

  $('img[data-src]').each((_idx, el) => {
    const src = $(el).attr('data-src');
    const proxied = resolveToProxy(src, finalUrl, mode, blockScripts);
    if (proxied) $(el).attr('data-src', proxied);
  });

  $('video[poster]').each((_idx, el) => {
    const poster = $(el).attr('poster');
    const proxied = resolveToProxy(poster, finalUrl, mode, blockScripts);
    if (proxied) $(el).attr('poster', proxied);
  });

  $('img[srcset], source[srcset]').each((_idx, el) => {
    const srcset = $(el).attr('srcset');
    if (srcset) {
      $(el).attr('srcset', rewriteSrcset(srcset, finalUrl, mode, blockScripts));
    }
  });

  $('form').each((_idx, el) => {
    const action = $(el).attr('action');
    if (action) {
      const proxied = resolveToProxy(action, finalUrl, mode, blockScripts);
      if (proxied) $(el).attr('action', proxied);
    }
    if ($(el).attr('target') === '_blank') {
      $(el).attr('target', '_self');
    }
  });

  // Rewrite inline <style> blocks
  $('style').each((_idx, el) => {
    const css = $(el).html();
    if (css) {
      $(el).html(rewriteCssText(css, finalUrl, mode, blockScripts));
    }
  });

  // Rewrite inline style="..." attributes
  $('[style]').each((_idx, el) => {
    const styleVal = $(el).attr('style');
    if (styleVal && styleVal.includes('url(')) {
      $(el).attr('style', rewriteCssText(styleVal, finalUrl, mode, blockScripts));
    }
  });

  if (mode === 'reader') {
    $('head').append(
      `<style data-aperture-reader="true">
        body { max-width: 860px !important; margin: 24px auto !important; padding: 0 20px !important; line-height: 1.65 !important; }
        img, video { max-width: 100% !important; height: auto !important; }
      </style>`,
    );
  }

  // Inject our lightweight proxy navigation bridge at top of <head>
  const bridgeScript = buildInjectedScript(finalUrl.toString(), mode, blockScripts);
  if ($('head').length > 0) {
    $('head').prepend(bridgeScript);
  } else {
    $.root().prepend(`<head>${bridgeScript}</head>`);
  }

  return $.html();
}

async function readResponseWithLimit(response: globalThis.Response): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    return Buffer.from(await response.arrayBuffer());
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('Requested resource exceeds the 12 MB proxy transfer limit.');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.use(express.raw({type: '*/*', limit: '2mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/api/inspect', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({error: 'Missing url query parameter.'});
      return;
    }

    try {
      const {response, finalUrl, redirectChain, latencyMs} = await fetchWithSafeRedirects(
        rawUrl,
        'GET',
        {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      );

      const buf = await readResponseWithLimit(response);
      const responseHeaders: Array<{name: string; value: string; stripped: boolean}> = [];
      const strippedHeaders: string[] = [];

      response.headers.forEach((value, name) => {
        const lower = name.toLowerCase();
        const isStripped = STRIPPED_RESPONSE_HEADERS.has(lower);
        if (isStripped) {
          strippedHeaders.push(name);
        }
        responseHeaders.push({name, value, stripped: isStripped});
      });

      res.json({
        requestedUrl: rawUrl,
        finalUrl: finalUrl.toString(),
        status: response.status,
        statusText: response.statusText || 'OK',
        contentType: response.headers.get('content-type') || 'application/octet-stream',
        latencyMs,
        sizeBytes: buf.byteLength,
        redirectChain,
        strippedHeaders,
        responseHeaders,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to inspect target URL.';
      res.status(400).json({error: message});
    }
  });

  app.all('/api/proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const mode = req.query.mode === 'reader' ? 'reader' : 'full';
    const blockScripts = req.query.blockScripts === '1';

    if (!rawUrl) {
      res.status(400).type('text/html').send(renderProxyErrorHtml('', 'No target URL was provided.'));
      return;
    }

    // Guard against recursive self-proxying
    const hostHeader = req.get('host') || '';
    try {
      const candidate = new URL(rawUrl);
      if (hostHeader && candidate.host.toLowerCase() === hostHeader.toLowerCase()) {
        res
          .status(400)
          .type('text/html')
          .send(renderProxyErrorHtml(rawUrl, 'Recursive proxying to this gateway is not allowed.'));
        return;
      }
    } catch {
      // validateTargetUrl handles invalid URLs below
    }

    try {
      const forwardHeaders: Record<string, string> = {
        'User-Agent':
          req.get('user-agent') ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept:
          req.get('accept') ||
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': req.get('accept-language') || 'en-US,en;q=0.9',
      };

      const reqContentType = req.get('content-type');
      if (reqContentType && req.method !== 'GET' && req.method !== 'HEAD') {
        forwardHeaders['Content-Type'] = reqContentType;
      }

      const bodyBuffer =
        req.method !== 'GET' && req.method !== 'HEAD' && Buffer.isBuffer(req.body)
          ? req.body
          : undefined;

      const {response, finalUrl} = await fetchWithSafeRedirects(
        rawUrl,
        req.method,
        forwardHeaders,
        bodyBuffer,
      );

      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const lowerType = contentType.toLowerCase();

      response.headers.forEach((value, name) => {
        if (!STRIPPED_RESPONSE_HEADERS.has(name.toLowerCase())) {
          res.setHeader(name, value);
        }
      });

      res.setHeader('X-Aperture-Final-Url', finalUrl.toString());
      res.setHeader('Cache-Control', 'no-store');

      if (req.method === 'HEAD') {
        res.status(response.status).end();
        return;
      }

      const buffer = await readResponseWithLimit(response);

      if (lowerType.includes('text/html') || lowerType.includes('application/xhtml+xml')) {
        const html = buffer.toString('utf-8');
        const rewritten = rewriteHtmlDocument(html, finalUrl, mode, blockScripts);
        res.status(response.status).setHeader('Content-Type', 'text/html; charset=utf-8').send(rewritten);
        return;
      }

      if (lowerType.includes('text/css')) {
        const css = buffer.toString('utf-8');
        const rewrittenCss = rewriteCssText(css, finalUrl, mode, blockScripts);
        res.status(response.status).setHeader('Content-Type', 'text/css; charset=utf-8').send(rewrittenCss);
        return;
      }

      res.status(response.status).setHeader('Content-Type', contentType).send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach the requested website.';
      res.status(502).type('text/html').send(renderProxyErrorHtml(rawUrl, message));
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aperture Web Proxy listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
