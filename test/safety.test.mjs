import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isValidIssueKey,
  keywords,
  truncateSummary,
  redactAdf,
  getSafeTicket,
  findSimilarResolved,
  postTriageNote,
  maskPiiInTicket,
  findKbArticles,
} from '../src/index.js';
import { sanitizeSpaceKey } from '../src/confluence.js';
import { pickRulesPage } from '../src/rules.js';

test('validates Jira issue keys and blocks JQL injection strings', () => {
  assert.equal(isValidIssueKey('IHD-4'), true);
  assert.equal(isValidIssueKey('IT_HELP-123'), true);
  assert.equal(isValidIssueKey('A1-1'), true);

  assert.equal(isValidIssueKey(''), false);
  assert.equal(isValidIssueKey('ihd-4'), false);
  assert.equal(isValidIssueKey('IHD-4 OR project = SECRET'), false);
  assert.equal(isValidIssueKey('IHD-4" --'), false);
  assert.equal(isValidIssueKey('123-4'), false);
  assert.equal(isValidIssueKey('IHD-'), false);
});

test('all issue-key actions reject malformed keys cleanly', async () => {
  const payload = { issueKey: 'IHD-1 OR 1=1', note: 'hello' };
  for (const fn of [getSafeTicket, findSimilarResolved, postTriageNote, maskPiiInTicket, findKbArticles]) {
    const res = await fn(payload);
    assert.match(res.error, /Invalid work item key/i);
  }
});

test('sanitizes KB_SPACE_KEY against CQL injection', () => {
  assert.equal(sanitizeSpaceKey('IKB'), 'IKB');
  assert.equal(sanitizeSpaceKey('~user_space'), '~user_space');
  assert.equal(sanitizeSpaceKey('  IT_KB2  '), 'IT_KB2');
  assert.equal(sanitizeSpaceKey('IKB" OR type = "page'), '');
  assert.equal(sanitizeSpaceKey(''), '');
});

test('keywords supports Unicode letters, strips stray hyphens, and drops symbol-only tokens', () => {
  const result = keywords('--- -- -vpn- error-809 réseau café पासवर्ड [REDACTED_EMAIL] ---');
  assert.ok(result.includes('vpn'));
  assert.ok(result.includes('error-809'));
  assert.ok(result.includes('réseau'));
  assert.ok(result.includes('café'));
  assert.ok(result.includes('पासवर्ड'));
  assert.ok(!result.includes('---'));
  assert.ok(!result.includes('-vpn-'));
  assert.ok(!result.includes('redacted_email'));

  assert.deepEqual(keywords('--- !!! ... [REDACTED_PHONE]'), []);
});

test('truncateSummary keeps masked summaries <= 255 chars and removes partial redaction tags', () => {
  const short = 'VPN issue for [REDACTED_EMAIL]';
  assert.equal(truncateSummary(short), short);

  const prefix = 'a'.repeat(248);
  const long = `${prefix}[REDACTED_EMAIL] extra`;
  const truncated = truncateSummary(long);
  assert.ok(truncated.length <= 255);
  assert.equal(truncated, prefix);
});

test('redactAdf redacts text, removes PII link marks, and redacts inlineCard/blockCard urls', () => {
  const doc = {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Email alice@example.com or click',
            marks: [{ type: 'link', attrs: { href: 'mailto:alice@example.com' } }],
          },
          {
            type: 'inlineCard',
            attrs: { url: 'https://example.com/user?email=bob@example.com' },
          },
        ],
      },
      {
        type: 'blockCard',
        attrs: { href: 'https://portal.example.com/reset?pwd=secret' },
      },
    ],
  };

  const { node, counts } = redactAdf(doc, {});
  assert.equal(node.content[0].content[0].text, 'Email [REDACTED_EMAIL] or click');
  assert.equal(node.content[0].content[0].marks, undefined);
  assert.equal(node.content[0].content[1].attrs.url, 'https://example.com/user?email=[REDACTED_EMAIL]');
  assert.equal(node.content[1].attrs.href, 'https://portal.example.com/reset?[REDACTED_PASSWORD]');
  // Link mark removal drops the mailto mark without incrementing counts
  assert.deepEqual(counts, { email: 2, password: 1 });
});

test('pickRulesPage chooses the most recently modified page', () => {
  const picked = pickRulesPage([
    { id: '1', lastModified: '2026-12-01T10:00:00Z' },
    { id: '3', lastModified: '2026-12-18T12:30:00Z' },
    { id: '2', lastModified: '2026-12-10T08:00:00Z' },
  ]);
  assert.equal(picked.id, '3');
  assert.equal(pickRulesPage([]), null);
});
