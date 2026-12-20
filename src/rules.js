// Reads the guardrail rules from a Confluence page called "Triage Guard Rules".
// If the page is missing or broken, the built-in rules are used.

import { searchPages, getPageText, sanitizeSpaceKey } from './confluence.js';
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

// Picks the most recently modified rules page when multiple pages share the title.
export function pickRulesPage(pages = []) {
  if (!pages.length) return null;
  const sorted = [...pages].sort((a, b) => {
    const tA = Date.parse(a.lastModified || '') || 0;
    const tB = Date.parse(b.lastModified || '') || 0;
    return tB - tA;
  });
  return sorted[0];
}

export async function loadRules() {
  const defaults = { disabled: [], customPii: [], customInjection: [], problems: [], source: 'built-in defaults' };
  try {
    const spaceKey = sanitizeSpaceKey(process.env.KB_SPACE_KEY);
    const spaceClause = spaceKey ? ` AND space = "${spaceKey}"` : '';
    const pages = await searchPages(`type = page${spaceClause} AND title = "${RULES_PAGE_TITLE}"`, 10);
    if (!pages.length) return defaults;

    const chosen = pickRulesPage(pages);
    const text = await getPageText(chosen.id);
    const rules = parseRules(text);
    const spaceInfo = chosen.space ? `space: ${chosen.space}` : 'unknown space';
    const source =
      pages.length > 1
        ? `Confluence page "${RULES_PAGE_TITLE}" (most recently modified of ${pages.length} matches, ${spaceInfo}, ID ${chosen.id})`
        : `Confluence page "${RULES_PAGE_TITLE}" (${spaceInfo}, ID ${chosen.id})`;

    return { ...rules, source };
  } catch (err) {
    console.error(`Could not load guardrail rules: ${err.message}`);
    return defaults;
  }
}
