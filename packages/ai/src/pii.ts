const PATTERNS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[EMAIL]"],
  [/\+?\d[\d\s().-]{7,}\d/g, "[PHONE]"],
  [/\b(?:\d[ -]?){13,16}\b/g, "[CARD]"],
  [/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, "[IP]"],
  // API-key-shaped tokens sometimes pasted into feedback
  [/\b(?:sk|pk|acip|ghp|xox[bप])[-_][A-Za-z0-9]{16,}\b/g, "[TOKEN]"],
];

/**
 * Redact common PII before feedback text is sent to an external LLM. Best-effort
 * regex masking — not a substitute for a DLP system, but removes the obvious
 * identifiers so raw emails/cards/keys never leave the box. Toggle via PII_REDACTION.
 */
export function redactPii(text: string): string {
  let out = text;
  for (const [re, repl] of PATTERNS) out = out.replace(re, repl);
  return out;
}
