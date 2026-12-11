import "server-only";
import { Errors } from "@/lib/errors";

/**
 * Tiny in-memory fixed-window rate limiter (no Redis).
 * Good enough for a single local Node.js process; resets when the server restarts.
 */
const buckets = globalThis.__leadflowRateLimits ?? new Map();
globalThis.__leadflowRateLimits = buckets;

/**
 * @param {string} key      e.g. "login:user@example.com" or "ai:userId"
 * @param {number} limit    max requests per window
 * @param {number} windowMs window length in milliseconds
 * @returns {{ allowed: boolean, retryAfterSeconds: number }}
 */
export function checkRateLimit(key, limit, windowMs) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    pruneOccasionally(now);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Throw a 429 AppError when the limit is exceeded. */
export function enforceRateLimit(key, limit, windowMs, message) {
  const result = checkRateLimit(key, limit, windowMs);
  if (!result.allowed) {
    throw Errors.rateLimited(
      message ?? `Too many requests. Please try again in ${result.retryAfterSeconds} seconds.`
    );
  }
}

/** Reset a key, e.g. after a successful login. */
export function resetRateLimit(key) {
  buckets.delete(key);
}

let lastPrune = 0;
function pruneOccasionally(now) {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Shared limits so they are easy to find and tune. */
export const LIMITS = {
  login: { limit: 8, windowMs: 10 * 60 * 1000 },
  register: { limit: 5, windowMs: 60 * 60 * 1000 },
  ai: { limit: 12, windowMs: 60 * 1000 },
  stt: { limit: 6, windowMs: 60 * 1000 },
};
