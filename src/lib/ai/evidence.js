/**
 * Evidence verification: every quote Gemini returns must actually appear in
 * the transcript. Matching ignores case, whitespace differences, Unicode
 * normalization and surrounding quotation marks. Quotes joined with "..." are
 * checked part by part. Anything not found is marked unverified.
 */

export function normalizeForMatch(text) {
  return String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[​-‍﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripWrapping(text) {
  return text.replace(/^["'“”‘’«»\s.,;:!?…-]+|["'“”‘’«»\s.,;:!?…-]+$/g, "");
}

/** True when the quote (or each "…"-separated part of it) occurs in the transcript. */
export function quoteInTranscript(quote, normalizedTranscript) {
  const cleaned = stripWrapping(normalizeForMatch(quote));
  if (!cleaned) return false;
  const parts = cleaned
    .split(/\s*(?:\.\.\.|…)\s*/)
    .map(stripWrapping)
    .filter((p) => p.length >= 2);
  if (!parts.length) return false;
  return parts.every((part) => normalizedTranscript.includes(part));
}

/**
 * Add `verified` to every quote-bearing item.
 * @returns {{ result: object, checked: number, unverified: number }}
 */
export function verifyEvidence(analysis, transcript) {
  const normalized = normalizeForMatch(transcript);
  let checked = 0;
  let unverified = 0;
  const mark = (item, key) => {
    const quote = item[key];
    if (!quote) return { ...item, verified: false, [key]: "" };
    checked += 1;
    const verified = quoteInTranscript(quote, normalized);
    if (!verified) unverified += 1;
    return { ...item, verified };
  };
  return {
    result: {
      ...analysis,
      requirements: analysis.requirements.map((r) => mark(r, "evidence_quote")),
      objections: analysis.objections.map((o) => mark(o, "evidence_quote")),
      engagement_indicators: analysis.engagement_indicators.map((e) => mark(e, "evidence_quote")),
      evidence: analysis.evidence.map((e) => mark(e, "quote")),
    },
    checked,
    unverified,
  };
}
