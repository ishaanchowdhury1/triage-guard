// Helpers for talking to Jira

import api, { route } from '@forge/api';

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
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,priority,status,labels,issuetype,project`
  );
  if (!res.ok) throw new Error(`Could not read ${issueKey} (HTTP ${res.status})`);
  return res.json();
}

export async function searchIssues(jql, maxResults = 20) {
  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql, maxResults, fields: ['summary', 'description', 'status', 'resolution'] }),
  });
  if (!res.ok) throw new Error(`Search failed (HTTP ${res.status}): ${await res.text()}`);
  const data = await res.json();
  return data.issues || [];
}

export async function getLastComment(issueKey) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=1`
  );
  if (!res.ok) return '';
  const data = await res.json();
  return data.comments?.length ? adfToText(data.comments[0].body).trim() : '';
}

// Adds an internal note (only visible to agents, not the customer)
export async function addInternalNote(issueKey, text) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      body: textToAdf(text),
      properties: [{ key: 'sd.public.comment', value: { internal: true } }],
    }),
  });
  if (!res.ok) throw new Error(`Could not add note to ${issueKey} (HTTP ${res.status}): ${await res.text()}`);
  return res.json();
}

// Updates the summary and/or description of a ticket
export async function updateIssueFields(issueKey, fields) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new Error(`Could not update ${issueKey} (HTTP ${res.status}): ${await res.text()}`);
}