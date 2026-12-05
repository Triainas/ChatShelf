import { PLATFORMS, type ChatItem, type Platform } from '../../core/models.ts';
import type { ChatImportAdapter, ImportOptions } from '../types.ts';
import {
  deterministicId,
  isRecord,
  normalizeTimestamp,
  normalizeTitle,
  truncateSnippet,
} from '../utils.ts';

interface QuickCaptureItem {
  id?: string;
  title?: string;
  url?: string;
  platform?: string;
  snippet?: string;
  createdAt?: string | number;
}

interface QuickCapturePayload {
  source: 'chatshelf-quick-capture';
  items: QuickCaptureItem[];
}

function inferPlatformFromUrl(url: string, explicit?: string): Platform {
  const norm = explicit?.toLowerCase();
  if (norm && (PLATFORMS as readonly string[]).includes(norm)) {
    return norm as Platform;
  }
  if (url.includes('chatgpt.com') || url.includes('chat.openai.com')) return 'chatgpt';
  if (url.includes('claude.ai')) return 'claude';
  if (url.includes('gemini.google.com')) return 'gemini';
  return 'other';
}

function extractIdFromUrl(url: string, platform: Platform, title: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter((s) => s.length > 0);
    const last = segments[segments.length - 1];
    if (last && last.length >= 4 && !['app', 'chat', 'c', 'new'].includes(last.toLowerCase())) {
      return `${platform}-${last}`;
    }
  } catch {
    // Fall back to deterministic hash
  }
  return deterministicId(platform, `${url || title}`);
}

function isQuickCapturePayload(input: unknown): input is QuickCapturePayload {
  return (
    isRecord(input) &&
    input.source === 'chatshelf-quick-capture' &&
    Array.isArray(input.items)
  );
}

export const quickCaptureAdapter: ChatImportAdapter = {
  name: 'quick-capture',
  platform: 'other',

  canParse(input: unknown): boolean {
    return isQuickCapturePayload(input);
  },

  parse(input: unknown, options?: ImportOptions): ChatItem[] {
    if (!isQuickCapturePayload(input)) return [];

    const nowIso = options?.fallbackDate ?? new Date().toISOString();
    const items: ChatItem[] = [];

    for (const raw of input.items) {
      if (!isRecord(raw)) continue;
      const url = typeof raw.url === 'string' ? raw.url.trim() : '';
      const title = normalizeTitle(raw.title);
      if (!url && title === 'Untitled Conversation') continue;

      const platform = inferPlatformFromUrl(url, typeof raw.platform === 'string' ? raw.platform : undefined);
      const id =
        typeof raw.id === 'string' && raw.id.trim().length > 0
          ? raw.id.trim()
          : extractIdFromUrl(url, platform, title);
      const createdAt = normalizeTimestamp(raw.createdAt, nowIso);
      const snippet = truncateSnippet(
        typeof raw.snippet === 'string' && raw.snippet.trim().length > 0 ? raw.snippet : title,
        options?.maxSnippetLength
      );

      items.push({
        id,
        platform,
        title,
        url,
        snippet,
        createdAt,
        tags: [],
      });
    }

    return items;
  },
};
