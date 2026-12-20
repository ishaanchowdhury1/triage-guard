// Helpers for talking to Jira

import api, { route } from '@forge/api';

// Jira caps comment bodies at 32,767 characters; stay comfortably below that.
export const MAX_COMMENT_LENGTH = 30000;

// Retries once after a short delay when Jira responds with HTTP 429 (rate limited).
async function fetchWithRetry(requestFn, delayMs = 400) {
  const res = await requestFn();
  if (res.status !== 429) return res;
  const retryAfterSec = Number(res.headers?.get?.('retry-after'));
  const waitMs =
    Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? Math.min(retryAfterSec * 1000, 2000) : delayMs;
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  return requestFn();
}

// Turns common Jira HTTP failures into short, user-friendly messages.
function friendlyJiraError(status, action, issueKey) {
  if (status === 403) return `You don't have permission to ${action} ${issueKey}.`;
  if (status === 404) return `Could not find ${issueKey}, or you don't have permission to ${action} it.`;
  if (status === 429) return 'Jira is temporarily rate-limiting requests. Please try again in a moment.';
  return `Could not ${action} ${issueKey} (HTTP ${status}).`;
}

// Jira stores descriptions and comments as a JSON tree (ADF). This turns it into plain text.
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  const children = (node.content || []).map(adfToText).join('');
  const blockTypes = ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote'];
  return blockTypes.includes(node.type) ? children + '\n' : children;
}

// Turns plain text into a simple ADF document (one paragraph per line)
export function textToAdf(text) {
  return {
    type: 'doc',
    version: 1,
    content: text
      .split('\n')
      .map((line) => ({
        type: 'paragraph',
        content: line.trim() ? [{ type: 'text', text: line }] : [],
      })),
  };
}

export async function getIssue(issueKey) {
  const res = await fetchWithRetry(() =>
    api.asUser().requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,description,priority,status,labels,issuetype,project`
    )
  );
  if (!res.ok) throw new Error(friendlyJiraError(res.status, 'view', issueKey));
  return res.json();
}

export async function searchIssues(jql, maxResults = 20) {
  const res = await fetchWithRetry(() =>
    api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql, maxResults, fields: ['summary', 'description', 'status', 'resolution'] }),
    })
  );
  if (!res.ok) {
    if (res.status === 403 || res.status === 404) {
      throw new Error(`You don't have permission to search similar tickets (HTTP ${res.status}).`);
    }
    if (res.status === 429) {
      throw new Error('Jira is temporarily rate-limiting requests. Please try again in a moment.');
    }
    throw new Error(`Search failed (HTTP ${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.issues || [];
}

// Reads the most recent useful fix comment, ignoring Triage Guard's own notes
// and preferring the newest comment with substantive text (> 20 characters).
export async function getLastComment(issueKey) {
  const res = await fetchWithRetry(() =>
    api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=5`)
  );
  if (!res.ok) return '';
  const data = await res.json();
  const comments = (data.comments || [])
    .map((c) => adfToText(c.body).trim())
    .filter((text) => text && !text.startsWith('🛡️ Triage Guard'));

  const substantive = comments.find((text) => text.length > 20);
  return substantive || comments[0] || '';
}

// Adds an internal note (only visible to agents, not the customer)
export async function addInternalNote(issueKey, text) {
  const safeText =
    text.length > MAX_COMMENT_LENGTH
      ? `${text.slice(0, MAX_COMMENT_LENGTH)}\n\n[Truncated to fit Jira comment limit.]`
      : text;

  const res = await fetchWithRetry(() =>
    api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        body: textToAdf(safeText),
        properties: [{ key: 'sd.public.comment', value: { internal: true } }],
      }),
    })
  );
  if (!res.ok) throw new Error(friendlyJiraError(res.status, 'add a note to', issueKey));
  return res.json();
}

// Updates the summary and/or description of a ticket
export async function updateIssueFields(issueKey, fields) {
  const res = await fetchWithRetry(() =>
    api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fields }),
    })
  );
  if (!res.ok) throw new Error(friendlyJiraError(res.status, 'edit', issueKey));
}