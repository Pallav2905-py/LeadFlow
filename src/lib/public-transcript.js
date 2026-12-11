/**
 * Transcripts leave the server through this: which speech engine produced one
 * is stored for research traceability but only reported as AUTOMATIC / MANUAL.
 */
export function publicTranscript(transcript) {
  if (!transcript) return transcript ?? null;
  return { ...transcript, source: transcript.source === "MANUAL" ? "MANUAL" : "AUTOMATIC" };
}
