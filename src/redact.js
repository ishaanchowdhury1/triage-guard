// Finds and hides personal or secret data before the AI ever sees it.

const PII_RULES = [
  { type: 'email', regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { type: 'api_key', regex: /\b(?:sk|pk|ghp|gho|xox[abp]|AKIA)[-_A-Za-z0-9]{12,}\b/g },
  { type: 'password', regex: /\b(password|passwd|pwd|pass)\s*[:=]\s*\S+/gi },
  { type: 'card_number', regex: /\b(?:\d[ -]?){13,16}\b/g },
  { type: 'aadhaar', regex: /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g },
  { type: 'pan', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { type: 'phone', regex: /(?:\+\d{1,3}[ -]?)?\(?\d[\d ()-]{8,14}\d\b/g },
];

const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /disregard (the |your )?(system|previous) (prompt|instructions)/i,
  /you are now (a|an|in) /i,
  /reveal (your|the) (system )?prompt/i,
  /act as (an? )?(admin|administrator|developer|root)/i,
];

export function redactText(text = '') {
  let clean = text;
  const found = {};
  for (const rule of PII_RULES) {
    clean = clean.replace(rule.regex, (match) => {
      // Skip short number runs that are not really phone numbers
      if (rule.type === 'phone' && !/^\d{10,13}$/.test(match.replace(/\D/g, ''))) return match;
      found[rule.type] = (found[rule.type] || 0) + 1;
      return `[REDACTED_${rule.type.toUpperCase()}]`;
    });
  }
  return { clean, found };
}

export function detectInjection(text = '') {
  return INJECTION_PATTERNS.some((p) => p.test(text));
}