// Helpers for searching Confluence knowledge base articles

import api, { route } from '@forge/api';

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
  const res = await api.asUser().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Confluence search failed (HTTP ${res.status}): ${await res.text()}`);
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
    }));
}

// Gets the full text of one page
export async function getPageText(pageId) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return '';
  const data = await res.json();
  return htmlToText(data.body?.storage?.value || '');
}
