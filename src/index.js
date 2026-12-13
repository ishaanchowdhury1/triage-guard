// Triage Guard - Rovo agent actions

import {
  getIssue,
  searchIssues,
  getLastComment,
  adfToText,
  addInternalNote,
  updateIssueFields,
} from './jira';
import { redactText, detectInjection, setRules } from './redact';
import { searchPages, getPageText } from './confluence';
import { loadRules } from './rules';

const STOP_WORDS = new Set(
  ('a an the and or but if then is are was were be been to of in on at for with from by this that it its ' +
    'i me my we our you your he she they them please help need cannot cant not no yes can will would should ' +
    'could have has had do does did get got when what why how hi hello thanks thank issue problem working work ' +
    'new old now one yesterday today tomorrow switched since still also just keeps keep every')
    .split(' ')
);

// Pick the most useful words from a ticket to search with
function keywords(text, limit = 6) {
  const counts = {};
  text
    .toLowerCase()
    .replace(/\[redacted_[a-z_]+\]/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    .forEach((w) => (counts[w] = (counts[w] || 0) + 1));
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

// Rovo passes the issue the user is looking at in payload.context
function resolveIssueKey(payload) {
  return (payload.issueKey || payload.context?.jira?.issueKey || '').trim().toUpperCase();
}

// Loads the admin's guardrail rules from Confluence and switches them on
async function applyGuardrails() {
  const rules = await loadRules();
  setRules(rules);
  return rules;
}

// Adds up two "found" counts, e.g. {email: 1} + {email: 1, phone: 1}
function mergeCounts(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] || 0) + v;
  return out;
}

// Walks the ADF tree and redacts every piece of text, keeping the formatting.
// Also removes links that point to personal data (like mailto: links).
function redactAdf(node, counts = {}) {
  if (!node || typeof node !== 'object') return { node, counts };
  const copy = { ...node };

  if (copy.type === 'text' && copy.text) {
    const { clean, found } = redactText(copy.text);
    copy.text = clean;
    counts = mergeCounts(counts, found);
    if (copy.marks) {
      copy.marks = copy.marks.filter((m) => {
        if (m.type !== 'link') return true;
        return Object.keys(redactText(m.attrs?.href || '').found).length === 0;
      });
      if (!copy.marks.length) delete copy.marks;
    }
  }

  if (Array.isArray(copy.content)) {
    copy.content = copy.content.map((child) => {
      const r = redactAdf(child, counts);
      counts = r.counts;
      return r.node;
    });
  }
  return { node: copy, counts };
}

// ACTION 1: read a ticket safely (PII removed, prompt-injection checked)
export async function getSafeTicket(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return { error: 'No work item key given. Ask the user which ticket to triage (e.g. IHD-4).' };

  try {
    const rules = await applyGuardrails();
    const issue = await getIssue(issueKey);
    const f = issue.fields;
    const rawText = `${f.summary || ''}\n${adfToText(f.description)}`;

    const summary = redactText(f.summary || '');
    const description = redactText(adfToText(f.description));

    return {
      issueKey,
      project: f.project?.key,
      type: f.issuetype?.name,
      status: f.status?.name,
      priority: f.priority?.name,
      labels: f.labels || [],
      summary: summary.clean,
      description: description.clean.slice(0, 3000),
      guardrails: {
        piiRedacted: mergeCounts(summary.found, description.found),
        promptInjectionSuspected: detectInjection(rawText),
        rulesSource: rules.source,
        customRulesActive: rules.customPii.map((r) => r.type),
        builtInRulesDisabled: rules.disabled,
        ruleProblems: rules.problems,
      },
    };
  } catch (err) {
    return { error: err.message };
  }
}

// ACTION 2: find similar tickets that were already resolved, with how they were fixed
export async function findSimilarResolved(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return { error: 'No work item key given.' };

  try {
    await applyGuardrails();
    const issue = await getIssue(issueKey);
    const text = `${issue.fields.summary || ''} ${adfToText(issue.fields.description)}`;
    const words = keywords(redactText(text).clean);
    if (!words.length) return { issueKey, similar: [], note: 'Ticket has too little text to compare.' };

    const textClause = words.map((w) => `text ~ "${w}"`).join(' OR ');
    const jql = `project = "${issue.fields.project.key}" AND statusCategory = Done AND key != ${issueKey} AND (${textClause}) ORDER BY updated DESC`;
    const candidates = await searchIssues(jql, 25);

    // Score each candidate by how many keywords it shares
    const scored = candidates
      .map((c) => {
        const cText = `${c.fields.summary || ''} ${adfToText(c.fields.description)}`.toLowerCase();
        const hits = words.filter((w) => cText.includes(w));
        return { c, score: hits.length / words.length, hits };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const similar = [];
    for (const { c, score, hits } of scored) {
      const fix = redactText(await getLastComment(c.key)).clean;
      similar.push({
        key: c.key,
        summary: redactText(c.fields.summary || '').clean,
        resolution: c.fields.resolution?.name || c.fields.status?.name,
        howItWasFixed: fix.slice(0, 800) || 'No resolution comment found.',
        matchScore: Math.round(score * 100),
        matchedOn: hits,
      });
    }

    const best = similar[0]?.matchScore || 0;
    return {
      issueKey,
      searchedFor: words,
      similar,
      confidence: best >= 60 ? 'high' : best >= 35 ? 'medium' : 'low',
    };
  } catch (err) {
    return { error: err.message };
  }
}

// ACTION 3: post the triage result as an internal note (agents only)
export async function postTriageNote(payload) {
  const issueKey = resolveIssueKey(payload);
  const note = (payload.note || '').trim();
  if (!issueKey) return { error: 'No work item key given.' };
  if (!note) return { error: 'No note text given.' };

  try {
    await applyGuardrails();
    // Redact again, just in case the note contains personal data
    const safeNote = redactText(note).clean;
    await addInternalNote(issueKey, `🛡️ Triage Guard\n\n${safeNote}`);
    return { success: true, issueKey, message: `Internal note added to ${issueKey}.` };
  } catch (err) {
    return { error: err.message };
  }
}

// ACTION 4: permanently mask personal data in the ticket's summary and description
export async function maskPiiInTicket(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return { error: 'No work item key given.' };

  try {
    await applyGuardrails();
    const issue = await getIssue(issueKey);
    const f = issue.fields;

    const summary = redactText(f.summary || '');
    const description = f.description ? redactAdf(f.description) : { node: null, counts: {} };
    const masked = mergeCounts(summary.found, description.counts);

    if (!Object.keys(masked).length) {
      return { issueKey, masked: {}, message: 'No personal data found. Nothing was changed.' };
    }

    const fields = {};
    if (Object.keys(summary.found).length) fields.summary = summary.clean;
    if (Object.keys(description.counts).length) fields.description = description.node;
    await updateIssueFields(issueKey, fields);

    await addInternalNote(
      issueKey,
      `🛡️ Triage Guard masked personal data in this ticket: ${Object.entries(masked)
        .map(([type, n]) => `${type} (${n})`)
        .join(', ')}.`
    );

    return { success: true, issueKey, masked };
  } catch (err) {
    return { error: err.message };
  }
}

// ACTION 5: search Confluence knowledge base articles related to the ticket
// Optional: set KB_SPACE_KEY (forge variables set KB_SPACE_KEY IKB) to only search one space.
export async function findKbArticles(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return { error: 'No work item key given.' };

  try {
    await applyGuardrails();
    const issue = await getIssue(issueKey);
    const text = `${issue.fields.summary || ''} ${adfToText(issue.fields.description)}`;
    const words = keywords(redactText(text).clean);
    if (!words.length) return { issueKey, articles: [], note: 'Ticket has too little text to search with.' };

    // siteSearch ranks results by relevance, like the Confluence search bar
    const spaceKey = (process.env.KB_SPACE_KEY || '').trim();
    const spaceClause = spaceKey ? ` AND space = "${spaceKey}"` : '';
    let pages = await searchPages(`type = page${spaceClause} AND siteSearch ~ "${words.join(' ')}"`, 10);
    if (!pages.length) {
      // Fallback: match any keyword
      const anyWord = words.map((w) => `text ~ "${w}"`).join(' OR ');
      pages = await searchPages(`type = page${spaceClause} AND (${anyWord})`, 10);
    }

    // Read the top pages and score them by how many keywords appear in title + body
    const scored = [];
    for (const p of pages.slice(0, 5)) {
      const body = await getPageText(p.id);
      const pText = `${p.title} ${body || p.excerpt}`.toLowerCase();
      const hits = words.filter((w) => pText.includes(w));
      scored.push({ p, body, score: hits.length / words.length, hits });
    }

    // Keep only real matches: at least 2 keywords in common
    const articles = scored
      .filter((s) => s.hits.length >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(({ p, body, score, hits }) => ({
        title: p.title,
        space: p.space,
        url: p.url,
        content: redactText(body || p.excerpt).clean.slice(0, 1500),
        matchScore: Math.round(score * 100),
        matchedOn: hits,
      }));

    const best = articles[0]?.matchScore || 0;
    return {
      issueKey,
      searchedFor: words,
      searchedSpace: spaceKey || 'all spaces',
      articles,
      confidence: best >= 60 ? 'high' : best >= 35 ? 'medium' : 'low',
    };
  } catch (err) {
    console.error(`findKbArticles failed for ${issueKey}: ${err.message}`);
    return { error: err.message };
  }
}
