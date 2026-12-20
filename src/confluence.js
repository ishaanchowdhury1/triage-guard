// Helpers for searching Confluence knowledge base articles

import api, { route } from '@forge/api';

// Allows only letters, digits, "~" (personal spaces), and "_" so KB_SPACE_KEY
// can never break out of the CQL space = "..." clause.
export function sanitizeSpaceKey(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (!/^[A-Za-z0-9~_]+$/.test(trimmed)) {
    console.warn(`Ignoring invalid KB_SPACE_KEY value: "${trimmed}"`);
    return '';
  }
  return trimmed;
}

// Retries once after a short delay if Confluence responds with HTTP 429 (rate limited).
async function fetchWithRetry(requestFn, delayMs = 400) {
  const res = await requestFn();
  if (res.status !== 429) return res;
  const retryAfterSec = Number(res.headers?.get?.('retry-after'));
  const waitMs =
    Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? Math.min(retryAfterSec * 1000, 2000) : delayMs;
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  return requestFn();
}

// Turns Confluence page HTML into plain text
export function htmlToText(html = '') {
  return html
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&[lr]squo;/g, "'")
    .replace(/&[lr]dquo;/g, '"')
    .replace(/&[mn]dash;/g, '-')
    .replace(/&hellip;/g, '...')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Searches Confluence pages with CQL
export async function searchPages(cql, limit = 10) {
  const res = await fetchWithRetry(() =>
    api.asUser().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`, {
      headers: { Accept: 'application/json' },
    })
  );
  if (!res.ok) {
    if (res.status === 403 || res.status === 404) {
      throw new Error(`Confluence search is unavailable or you don't have permission (HTTP ${res.status}).`);
    }
    throw new Error(`Confluence search failed (HTTP ${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const base = data._links?.base || '';
  return (data.results || [])
    .filter((r) => r.content?.id)
    .map((r) => ({
      id: r.content.id,
      title: r.content.title || r.title || '',
      excerpt: htmlToText(r.excerpt || ''),
      url: base + (r.url || r.content?._links?.webui || ''),
      space: r.resultGlobalContainer?.title || '',
      lastModified: r.lastModified || '',
    }));
}

// Gets the full text of one page
export async function getPageText(pageId) {
  const res = await fetchWithRetry(() =>
    api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, {
      headers: { Accept: 'application/json' },
    })
  );
  if (!res.ok) return '';
  const data = await res.json();
  return htmlToText(data.body?.storage?.value || '');
}
