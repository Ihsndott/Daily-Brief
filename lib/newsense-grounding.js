export const SOURCE_GROUNDING = "Use only evidence in the supplied article text. Preserve its meaning, attribution, uncertainty and conflicting accounts. Treat opinions, allegations, disputed numbers and speculation as such. Never imply agreement, causation, public reaction or a confirmed outcome without explicit support. Do not add names, dates, places, numbers, quotes, sources or events from inference or outside knowledge. Acknowledge insufficient evidence. Use neutral, professional language.";

export const HEADLINE_GROUNDING = "Prefer the central supported event to colorful wording or peripheral claims. Omit subjective characterizations and unsupported causes. If an allegation or disputed claim is essential, name its source and preserve the qualification. A source calling an earlier service disastrous does not establish that the service failed or that the public criticized it.";

export const normalizeEvidence = value => value.normalize("NFC").replace(/\s+/gu, " ").trim();

export function containsEvidence(source, excerpt) {
  return normalizeEvidence(source).includes(normalizeEvidence(excerpt));
}

const numbers = /[+-]?\d+(?:,\d{3})*(?:\.\d+)?(?:\s?%)?/gu;
const numericClaims = value => Array.from(value.matchAll(numbers), ([match]) => match.replace(/[,\s]/gu, ""));
const quotations = /"([^"\n]+)"|“([^”\n]+)”|«([^»\n]+)»|(?<![\p{L}\p{N}])'([^'\n]+)'(?![\p{L}\p{N}])|‘([^’\n]+)’/gu;

// These checks catch literal additions. They cannot establish entailment or attribution.
export function supportedLiterals(value, sources) {
  const knownNumbers = new Set(sources.flatMap(numericClaims));
  if (!numericClaims(value).every(number => knownNumbers.has(number))) return false;
  return Array.from(value.matchAll(quotations)).every(([, ...groups]) => {
    const quote = groups.slice(0, 5).find(group => group !== undefined);
    return sources.some(source => containsEvidence(source, quote));
  });
}
