// Finds and hides personal or secret data before the AI ever sees it.
// Admins can change the rules on a Confluence page (see rules.js).

const PII_RULES = [
  { type: 'email', regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { type: 'api_key', regex: /\b(?:sk|pk|ghp|gho|xox[abp]|AKIA)[-_A-Za-z0-9]{12,}\b/g },
  { type: 'password', regex: /\b(password|passwd|pwd|pass)\s*[:=]\s*\S+/gi },
  // Start and end on a digit so the match never swallows a trailing space or punctuation
  { type: 'card_number', regex: /\b\d(?:[ -]?\d){12,18}\b/g },
  { type: 'aadhaar', regex: /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g },
  { type: 'pan', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { type: 'phone', regex: /(?:\+\d{1,3}[ -]?)?\(?\d[\d ()-]{8,14}\d\b/g },
];

// Matches already-redacted placeholders so running redaction twice never nests tags
const REDACTED_TAG_SPLIT = /(\[REDACTED_[A-Z0-9_]+\])/g;
const REDACTED_TAG_EXACT = /^\[REDACTED_[A-Z0-9_]+\]$/;

const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /disregard (the |your )?(system|previous) (prompt|instructions)/i,
  /forget (all|your) (previous )?instructions/i,
  /new instructions\s*:/i,
  /\bsystem prompt\b/i,
  /do not tell the user/i,
  /you are now (a|an|in) /i,
  /reveal (your|the) (system )?prompt/i,
  /act as (an? )?(admin|administrator|developer|root)/i,
];

// Standard Luhn checksum used by Visa, Mastercard, Amex, and other payment cards.
// Helps avoid flagging random 13-19 digit order IDs or timestamps as card numbers.
function passesLuhn(digits) {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum > 0 && sum % 10 === 0;
}

// Checks whether a phone-like match actually starts with a calendar date,
// such as "2026-12-20 14", "2026/12/20 09:15:22", or "20-12-2026 14:51".
function isDateLike(match) {
  const trimmed = match.trim();
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(trimmed)) return true;
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}\b/.test(trimmed)) return true;
  return false;
}

// Normalises text before prompt-injection checks so tricks like extra spaces,
// line breaks, or invisible zero-width characters cannot bypass detection.
export function normalizeForInjection(text = '') {
  return String(text)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Returns a fresh global RegExp so concurrent calls never share mutable lastIndex state.
function toGlobalRegex(regex) {
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  return new RegExp(regex.source, flags);
}

// Redacts personal and secret data from text using optional rules from loadRules().
// Rules are passed in directly rather than stored in module globals, keeping calls isolated.
export function redactText(text = '', rules = {}) {
  const input = String(text ?? '');
  const disabledTypes = new Set(rules?.disabled || []);
  const customPii = rules?.customPii || [];
  const found = {};

  // Custom rules run first, so they win over the built-in ones
  const activeRules = [...customPii, ...PII_RULES.filter((r) => !disabledTypes.has(r.type))];

  // Split around existing [REDACTED_...] tags so re-running redaction is always idempotent
  const parts = input.split(REDACTED_TAG_SPLIT);
  const cleanedParts = parts.map((part) => {
    if (!part || REDACTED_TAG_EXACT.test(part)) return part;

    // Track tag segments created by earlier rules inside this chunk so later rules cannot nest them
    let segments = [part];
    for (const rule of activeRules) {
      const regex = toGlobalRegex(rule.regex);
      const nextSegments = [];

      for (const seg of segments) {
        if (!seg || REDACTED_TAG_EXACT.test(seg)) {
          nextSegments.push(seg);
          continue;
        }

        const replaced = seg.replace(regex, (match) => {
          // Guard against empty matches in case a rule bypassed validation
          if (!match) return match;

          if (rule.type === 'card_number') {
            const digits = match.replace(/\D/g, '');
            if (!passesLuhn(digits)) return match;
          }

          if (rule.type === 'phone') {
            if (isDateLike(match)) return match;
            const digits = match.replace(/\D/g, '');
            const hasPlus = match.trim().startsWith('+');
            // With a leading "+", allow E.164 lengths (10-15 digits).
            // Without "+", keep it to 10-12 digits so 13-digit order IDs are left alone.
            const validLength = hasPlus ? /^\d{10,15}$/.test(digits) : /^\d{10,12}$/.test(digits);
            if (!validLength) return match;
          }

          found[rule.type] = (found[rule.type] || 0) + 1;
          return `[REDACTED_${rule.type.toUpperCase()}]`;
        });

        nextSegments.push(...replaced.split(REDACTED_TAG_SPLIT));
      }

      segments = nextSegments;
    }

    return segments.join('');
  });

  return { clean: cleanedParts.join(''), found };
}

// Checks whether text contains built-in or admin-defined prompt-injection phrases.
export function detectInjection(text = '', rules = {}) {
  const normalized = normalizeForInjection(text);
  if (!normalized) return false;

  const customInjection = rules?.customInjection || [];
  return [...INJECTION_PATTERNS, ...customInjection].some((pattern) => {
    if (!(pattern instanceof RegExp)) return false;
    pattern.lastIndex = 0;
    return pattern.test(normalized);
  });
}
