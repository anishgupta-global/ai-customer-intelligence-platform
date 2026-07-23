const MARKERS: Record<string, RegExp> = {
  de: /\b(und|nicht|ich|das|ist|mit|ein|eine|für|aber|sehr|wird|kann|wenn)\b/gi,
  fr: /\b(le|la|les|est|pas|une|des|pour|avec|mais|très|nous|vous)\b/gi,
  es: /\b(el|la|los|las|no|una|para|con|pero|muy|está|porque)\b/gi,
  pt: /\b(não|uma|para|com|mas|muito|está|porque|você|obrigado)\b/gi,
};

/**
 * Lightweight stopword-frequency language guess (en | de | fr | es | pt).
 * Zero-dependency and good enough to tag feedback; defaults to "en".
 */
export function detectLanguage(text: string): string {
  const sample = text.slice(0, 400);
  let best = "en";
  let bestScore = 1; // English is the default unless another clearly wins
  for (const [lang, re] of Object.entries(MARKERS)) {
    const score = (sample.match(re) ?? []).length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}
