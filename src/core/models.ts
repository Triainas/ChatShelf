/**
 * Core platform-agnostic domain models for ChatShelf.
 * All user data stored using these models remains strictly local (IndexedDB).
 */

export type Platform = 'chatgpt' | 'claude' | 'gemini' | 'other';

export const PLATFORMS: readonly Platform[] = ['chatgpt', 'claude', 'gemini', 'other'] as const;

export const DEFAULT_SNIPPET_MAX_LENGTH = 280;

/**
 * Normalized representation of a single LLM conversation.
 * Preserves `url` (for instant jump-back links) and `createdAt` (for ordering/recency),
 * while keeping `snippet` bounded for fast local indexing and minimal-context classification.
 */
export interface ChatItem {
  id: string;
  platform: Platform;
  title: string;
  url: string;
  snippet: string;
  createdAt: string; // ISO-8601 UTC timestamp
  projectId?: string;
  tags: string[];
  summary?: string;
  /** Local-only plain-text excerpt (e.g., Gemini Takeout reply); never sent to any classifier. */
  previewText?: string;
  /** User-pinned / starred conversation for quick recall. */
  starred?: boolean;
  /** When true, manual project/tag edits are preserved across auto re-clustering. */
  locked?: boolean;
}

/**
 * A smart project cluster grouping related conversations across platforms.
 */
export interface ProjectCluster {
  id: string;
  name: string;
  description: string;
  color?: string;
}

/**
 * Classification assignment for a single ChatItem.
 */
export interface ChatAssignment {
  chatId: string;
  projectId: string;
  tags: string[];
  summary: string;
}

/**
 * Strict structured output returned by any BatchClassifier (mock or live LLM).
 * Uses an array of `assignments` (rather than a dynamic key map) so it is
 * 100% compatible with strict JSON Schema (`additionalProperties: false`).
 */
export interface BatchClassificationResult {
  projects: ProjectCluster[];
  assignments: ChatAssignment[];
}
