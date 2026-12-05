import type { ChatItem } from '../core/models.ts';
import { chatgptAdapter } from './adapters/chatgpt.ts';
import { claudeAdapter } from './adapters/claude.ts';
import { geminiAdapter } from './adapters/gemini.ts';
import { markdownAdapter } from './adapters/markdown.ts';
import { quickCaptureAdapter } from './adapters/quick-capture.ts';
import type { ChatImportAdapter, ImportOptions } from './types.ts';

export type { ChatImportAdapter, ImportOptions } from './types.ts';
export { chatgptAdapter, claudeAdapter, geminiAdapter, markdownAdapter, quickCaptureAdapter };

const DEFAULT_ADAPTERS: readonly ChatImportAdapter[] = [
  quickCaptureAdapter,
  chatgptAdapter,
  claudeAdapter,
  geminiAdapter,
  markdownAdapter,
];

/**
 * Parses raw exported chat content (JSON string, parsed JSON object/array, or Markdown string)
 * into normalized `ChatItem[]` using isolated platform adapters.
 */
export function parseChatExport(
  rawInput: unknown,
  options?: ImportOptions,
  adapters: readonly ChatImportAdapter[] = DEFAULT_ADAPTERS
): ChatItem[] {
  let prepared: unknown = rawInput;

  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (trimmed.length === 0) {
      return [];
    }
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        prepared = JSON.parse(trimmed);
      } catch {
        // Fall through so Markdown or error handling decides.
        prepared = rawInput;
      }
    }
  }

  let selectedAdapter: ChatImportAdapter | undefined;

  if (options?.platform) {
    selectedAdapter = adapters.find(
      (adapter) => adapter.platform === options.platform && adapter.canParse(prepared)
    );
  }

  if (!selectedAdapter) {
    selectedAdapter = adapters.find((adapter) => adapter.canParse(prepared));
  }

  if (!selectedAdapter) {
    throw new Error('Unsupported or unrecognized chat export format.');
  }

  const parsed = selectedAdapter.parse(prepared, options);

  // Deduplicate by id while preserving first-seen order
  const seen = new Set<string>();
  const unique: ChatItem[] = [];
  for (const item of parsed) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      unique.push(item);
    }
  }
  return unique;
}
