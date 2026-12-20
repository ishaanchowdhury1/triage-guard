// Reads the guardrail rules from a Confluence page called "Triage Guard Rules".
// If the page is missing or broken, the built-in rules are used.

import { searchPages, getPageText } from './confluence.js';
import { normalizeForInjection } from './redact.js';

const RULES_PAGE_TITLE = 'Triage Guard Rules';
const BUILT_IN_TYPES = ['email', 'api_key', 'password', 'card_number', 'aadhaar', 'pan', 'phone'];

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Turns the page text into rules. Each rule is one line:
//   custom: employee_id = EMP-\d+
//   disable: pan
//   injection: transfer all funds
export function parseRules(text) {
  const disabled = [];
  const customPii = [];
  const customInjection = [];
  const problems = [];

  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-*]\s*/, '');
    const match = line.match(/^(custom|disable|injection)\s*:\s*(.+)$/i);
    if (!match) continue;
    const kind = match[1].toLowerCase();
    const value = match[2].trim();

    if (kind === 'disable') {
      const type = value.toLowerCase();
      if (BUILT_IN_TYPES.includes(type)) disabled.push(type);
      else problems.push(`Unknown rule to disable: ${value}`);
    } else if (kind === 'injection') {
      const phrase = normalizeForInjection(value);
      if (!phrase) {
        problems.push(`Empty injection phrase ignored: ${value}`);
        continue;
      }
      customInjection.push(new RegExp(escapeRegex(phrase), 'i'));
    } else {
      const eq = value.indexOf('=');
      if (eq < 1) {
        problems.push(`Custom rule needs "name = pattern": ${value}`);
        continue;
      }
      const name = value
        .slice(0, eq)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const pattern = value.slice(eq + 1).trim();
      if (!name) {
        problems.push(`Custom rule has an invalid name: ${value}`);
        continue;
      }
      try {
        const regex = new RegExp(pattern.slice(0, 200), 'g');
        // Reject patterns like "x*" or "a?" that match empty text and would insert tags everywhere
        if (regex.test('')) {
          problems.push(`Pattern for ${name} matches empty text and was ignored: ${pattern}`);
          continue;
        }
        regex.lastIndex = 0;
        customPii.push({ type: name, regex });
      } catch (err) {
        problems.push(`Bad pattern for ${name}: ${err.message}`);
      }
    }
  }
  return { disabled, customPii, customInjection, problems };
}

export async function loadRules() {
  const defaults = { disabled: [], customPii: [], customInjection: [], problems: [], source: 'built-in defaults' };
  try {
    const spaceKey = (process.env.KB_SPACE_KEY || '').trim();
    const spaceClause = spaceKey ? ` AND space = "${spaceKey}"` : '';
    const pages = await searchPages(`type = page${spaceClause} AND title = "${RULES_PAGE_TITLE}"`, 1);
    if (!pages.length) return defaults;

    const text = await getPageText(pages[0].id);
    const rules = parseRules(text);
    return { ...rules, source: `Confluence page "${RULES_PAGE_TITLE}"` };
  } catch (err) {
    console.error(`Could not load guardrail rules: ${err.message}`);
    return defaults;
  }
}
