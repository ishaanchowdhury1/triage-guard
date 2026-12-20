// Triage Guard - Rovo agent actions

import {
  getIssue,
  searchIssues,
  getLastComment,
  adfToText,
  addInternalNote,
  updateIssueFields,
} from './jira.js';
import { redactText, detectInjection } from './redact.js';
import { searchPages, getPageText, sanitizeSpaceKey } from './confluence.js';
import { loadRules } from './rules.js';

const ISSUE_KEY_REGEX = /^[A-Z][A-Z0-9_]+-\d+$/;
const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9_]+$/;
const MAX_SUMMARY_LENGTH = 255;

const STOP_WORDS = new Set(
  ('a an the and or but if then is are was were be been to of in on at for with from by this that it its ' +
    'i me my we our you your he she they them please help need cannot cant not no yes can will would should ' +
    'could have has had do does did get got when what why how hi hello thanks thank issue problem working work ' +
    'new old now one yesterday today tomorrow switched since still also just keeps keep every')
    .split(' ')
);

// Validates Jira issue keys coming from Rovo/LLM inputs before they enter URLs or JQL.
export function isValidIssueKey(issueKey) {
  return ISSUE_KEY_REGEX.test(String(issueKey || ''));
}

// Truncates a masked summary to Jira's 255-character limit without leaving a half-cut tag.
export function truncateSummary(text, maxLen = MAX_SUMMARY_LENGTH) {
  const str = String(text || '');
  if (str.length <= maxLen) return str;
  const sliced = str.slice(0, maxLen);
  const lastOpen = sliced.lastIndexOf('[');
  if (lastOpen !== -1 && sliced.indexOf(']', lastOpen) === -1) {
    const tail = sliced.slice(lastOpen);
    if ('[REDACTED_'.startsWith(tail) || tail.startsWith('[REDACTED_')) {
      return sliced.slice(0, lastOpen).trimEnd();
    }
  }
  return sliced;
}

// Pick the most useful words from a ticket to search with.
// Supports Unicode letters, combining marks (e.g. Hindi/Arabic), and digits, and strips stray hyphens.
export function keywords(text, limit = 6) {
  const counts = {};
  String(text || '')
    .toLowerCase()
    .replace(/\[redacted_[a-z0-9_]+\]/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 2 && /[\p{L}\p{N}]/u.test(w) && !STOP_WORDS.has(w))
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

// Validates the resolved key and returns a friendly error message when missing or malformed.
function validateIssueKey(issueKey, missingMessage = 'No work item key given.') {
  if (!issueKey) return missingMessage;
  if (!isValidIssueKey(issueKey)) {
    return `Invalid work item key "${issueKey}". Use a Jira key like IHD-4.`;
  }
  return null;
}

// Adds up two "found" counts, e.g. {email: 1} + {email: 1, phone: 1}
function mergeCounts(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] || 0) + v;
  return out;
}

// Checks whether a ticket belongs to a Jira Service Management (service_desk) project.
// In standard Jira projects, sd.public.comment is ignored and notes become PUBLIC.
function isServiceDeskProject(issue) {
  return issue?.fields?.project?.projectTypeKey === 'service_desk';
}

// Walks the ADF tree and redacts every piece of text, keeping the formatting.
// Also removes links that point to personal data (like mailto: links) and redacts
// PII inside url/href attributes on inlineCard and blockCard nodes.
export function redactAdf(node, rules = {}, counts = {}) {
  if (!node || typeof node !== 'object') return { node, counts };
  const copy = { ...node };

  if (copy.type === 'text' && copy.text) {
    const { clean, found } = redactText(copy.text, rules);
    copy.text = clean;
    counts = mergeCounts(counts, found);
    if (copy.marks) {
      copy.marks = copy.marks.filter((m) => {
        if (m.type !== 'link') return true;
        return Object.keys(redactText(m.attrs?.href || '', rules).found).length === 0;
      });
      if (!copy.marks.length) delete copy.marks;
    }
  }

  if ((copy.type === 'inlineCard' || copy.type === 'blockCard') && copy.attrs && typeof copy.attrs === 'object') {
    const nextAttrs = { ...copy.attrs };
    let attrChanged = false;
    for (const attrKey of ['url', 'href']) {
      if (typeof nextAttrs[attrKey] === 'string' && nextAttrs[attrKey]) {
        const { clean, found } = redactText(nextAttrs[attrKey], rules);
        if (Object.keys(found).length > 0) {
          nextAttrs[attrKey] = clean;
          counts = mergeCounts(counts, found);
          attrChanged = true;
        }
      }
    }
    if (attrChanged) copy.attrs = nextAttrs;
  }

  if (Array.isArray(copy.content)) {
    copy.content = copy.content.map((child) => {
      const r = redactAdf(child, rules, counts);
      counts = r.counts;
      return r.node;
    });
  }
  return { node: copy, counts };
}

// ACTION 1: read a ticket safely (PII removed, prompt-injection checked)
export async function getSafeTicket(payload) {
  const issueKey = resolveIssueKey(payload);
  const keyError = validateIssueKey(
    issueKey,
    'No work item key given. Ask the user which ticket to triage (e.g. IHD-4).'
  );
  if (keyError) return { error: keyError };

  try {
    const rules = await loadRules();
    const issue = await getIssue(issueKey);
    const f = issue.fields;
    const rawText = `${f.summary || ''}\n${adfToText(f.description)}`;

    const summary = redactText(f.summary || '', rules);
    const description = redactText(adfToText(f.description), rules);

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
        promptInjectionSuspected: detectInjection(rawText, rules),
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
  const keyError = validateIssueKey(issueKey);
  if (keyError) return { error: keyError };

  try {
    const rules = await loadRules();
    const issue = await getIssue(issueKey);
    const projectKey = issue.fields.project?.key || '';
    if (!PROJECT_KEY_REGEX.test(projectKey)) {
      return { issueKey, similar: [], confidence: 'low', note: 'Could not determine a valid project key.' };
    }

    const text = `${issue.fields.summary || ''} ${adfToText(issue.fields.description)}`;
    const words = keywords(redactText(text, rules).clean);
    if (!words.length) {
      return { issueKey, similar: [], confidence: 'low', note: 'Ticket has too little usable text to compare.' };
    }

    const textClause = words.map((w) => `text ~ "${w}"`).join(' OR ');
    const jql = `project = "${projectKey}" AND statusCategory = Done AND key != ${issueKey} AND (${textClause}) ORDER BY updated DESC`;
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

    // Fetch fix comments in parallel to stay well inside Forge's action time limit
    const similar = await Promise.all(
      scored.map(async ({ c, score, hits }) => {
        const rawSummary = c.fields.summary || '';
        const rawFix = await getLastComment(c.key);
        const fix = redactText(rawFix, rules).clean;
        return {
          key: c.key,
          summary: redactText(rawSummary, rules).clean,
          resolution: c.fields.resolution?.name || c.fields.status?.name,
          howItWasFixed: fix.slice(0, 800) || 'No resolution comment found.',
          matchScore: Math.round(score * 100),
          matchedOn: hits,
          promptInjectionSuspected: detectInjection(`${rawSummary}\n${rawFix}`, rules),
        };
      })
    );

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
  const keyError = validateIssueKey(issueKey);
  if (keyError) return { error: keyError };

  const note = (payload.note || '').trim();
  if (!note) return { error: 'No note text given.' };

  try {
    const rules = await loadRules();
    const issue = await getIssue(issueKey);
    if (!isServiceDeskProject(issue)) {
      const projectKey = issue.fields?.project?.key || issueKey;
      return {
        error:
          `Refused to post an internal note on ${issueKey}: project ${projectKey} is not a Jira Service Management ` +
          '(service_desk) project. In standard Jira projects, the internal-note flag is ignored and the note would be public.',
      };
    }

    // Redact again, just in case the note contains personal data
    const safeNote = redactText(note, rules).clean;
    await addInternalNote(issueKey, `🛡️ Triage Guard\n\n${safeNote}`);
    return { success: true, issueKey, message: `Internal note added to ${issueKey}.` };
  } catch (err) {
    return { error: err.message };
  }
}

// ACTION 4: permanently mask personal data in the ticket's summary and description
export async function maskPiiInTicket(payload) {
  const issueKey = resolveIssueKey(payload);
  const keyError = validateIssueKey(issueKey);
  if (keyError) return { error: keyError };

  try {
    const rules = await loadRules();
    const issue = await getIssue(issueKey);
    if (!isServiceDeskProject(issue)) {
      const projectKey = issue.fields?.project?.key || issueKey;
      return {
        error:
          `Refused to mask ${issueKey}: project ${projectKey} is not a Jira Service Management (service_desk) project. ` +
          'Because this action also records an internal audit note, it only runs on service desk projects where internal visibility is enforced.',
      };
    }

    const f = issue.fields;
    const summary = redactText(f.summary || '', rules);
    const description = f.description ? redactAdf(f.description, rules) : { node: null, counts: {} };
    const masked = mergeCounts(summary.found, description.counts);

    if (!Object.keys(masked).length) {
      return { issueKey, masked: {}, message: 'No personal data found. Nothing was changed.' };
    }

    const fields = {};
    if (Object.keys(summary.found).length) fields.summary = truncateSummary(summary.clean);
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
  const keyError = validateIssueKey(issueKey);
  if (keyError) return { error: keyError };

  try {
    const rules = await loadRules();
    const issue = await getIssue(issueKey);
    const text = `${issue.fields.summary || ''} ${adfToText(issue.fields.description)}`;
    const words = keywords(redactText(text, rules).clean);
    if (!words.length) {
      return { issueKey, articles: [], confidence: 'low', note: 'Ticket has too little usable text to search with.' };
    }

    const spaceKey = sanitizeSpaceKey(process.env.KB_SPACE_KEY);
    const spaceClause = spaceKey ? ` AND space = "${spaceKey}"` : '';

    // Confluence might not be installed or accessible; degrade gracefully instead of failing triage.
    let pages;
    let scored;
    try {
      // siteSearch ranks results by relevance, like the Confluence search bar
      pages = await searchPages(`type = page${spaceClause} AND siteSearch ~ "${words.join(' ')}"`, 10);
      if (!pages.length) {
        // Fallback: match any keyword
        const anyWord = words.map((w) => `text ~ "${w}"`).join(' OR ');
        pages = await searchPages(`type = page${spaceClause} AND (${anyWord})`, 10);
      }

      // Read the top pages in parallel and score them by keyword overlap in title + body
      scored = await Promise.all(
        pages.slice(0, 5).map(async (p) => {
          const body = await getPageText(p.id);
          const pText = `${p.title} ${body || p.excerpt}`.toLowerCase();
          const hits = words.filter((w) => pText.includes(w));
          return { p, body, score: hits.length / words.length, hits };
        })
      );
    } catch (confluenceErr) {
      console.error(`Confluence KB search unavailable for ${issueKey}: ${confluenceErr.message}`);
      return {
        issueKey,
        searchedFor: words,
        searchedSpace: spaceKey || 'all spaces',
        articles: [],
        confidence: 'low',
        note: 'Confluence knowledge base is unavailable or could not be searched right now.',
      };
    }

    // Keep only real matches: at least 2 keywords in common
    const articles = scored
      .filter((s) => s.hits.length >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(({ p, body, score, hits }) => {
        const rawContent = body || p.excerpt;
        return {
          title: p.title,
          space: p.space,
          url: p.url,
          content: redactText(rawContent, rules).clean.slice(0, 1500),
          matchScore: Math.round(score * 100),
          matchedOn: hits,
          promptInjectionSuspected: detectInjection(`${p.title}\n${rawContent}`, rules),
        };
      });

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
