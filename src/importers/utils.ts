import { DEFAULT_SNIPPET_MAX_LENGTH } from '../core/models.ts';

/**
 * Collapses whitespace and truncates text to a bounded single-paragraph snippet.
 */
export function truncateSnippet(
  raw: string,
  maxLength: number = DEFAULT_SNIPPET_MAX_LENGTH
): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  const sliceLen = Math.max(0, maxLength - 1);
  return `${cleaned.slice(0, sliceLen).trimEnd()}…`;
}

/**
 * Normalizes Unix timestamps (seconds or milliseconds) or date strings to ISO-8601 UTC.
 */
export function normalizeTimestamp(
  value: unknown,
  fallbackIso: string = new Date(0).toISOString()
): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Heuristic: values < 1e12 are Unix seconds; >= 1e12 are Unix milliseconds.
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? fallbackIso : date.toISOString();
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const trimmed = value.trim();
    const numeric = Number(trimmed);
    if (!Number.isNaN(numeric) && /^\d+(\.\d+)?$/.test(trimmed)) {
      return normalizeTimestamp(numeric, fallbackIso);
    }
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? fallbackIso : date.toISOString();
  }

  return fallbackIso;
}

/**
 * Generates a deterministic, lightweight hash ID when an export omits an explicit ID.
 */
export function deterministicId(prefix: string, seed: string): string {
  let hash = 2166136261; // FNV-1a 32-bit offset basis
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Ensures a title is non-empty and trimmed.
 */
export function normalizeTitle(value: unknown, fallback: string = 'Untitled Conversation'): string {
  if (typeof value === 'string') {
    const cleaned = value.replace(/\s+/g, ' ').trim();
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return fallback;
}

/**
 * Type guard for plain JSON objects.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
