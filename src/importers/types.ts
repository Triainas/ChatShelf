import type { ChatItem, Platform } from '../core/models.ts';

export interface ImportOptions {
  /** Optional platform hint to bypass auto-detection. */
  platform?: Platform;
  /** Maximum character length for ChatItem.snippet (default: 280). */
  maxSnippetLength?: number;
  /** Fallback ISO timestamp when an exported item has no valid date. */
  fallbackDate?: string;
}

/**
 * Isolated per-platform parser contract.
 * Schema changes in one LLM provider should only require updating its adapter.
 */
export interface ChatImportAdapter {
  readonly name: string;
  readonly platform: Platform;
  canParse(input: unknown): boolean;
  parse(input: unknown, options?: ImportOptions): ChatItem[];
}
