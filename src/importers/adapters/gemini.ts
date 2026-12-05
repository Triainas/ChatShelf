import type { ChatItem } from '../../core/models.ts';
import type { ChatImportAdapter, ImportOptions } from '../types.ts';
import {
  deterministicId,
  isRecord,
  normalizeTimestamp,
  normalizeTitle,
  truncateSnippet,
} from '../utils.ts';

interface GeminiTurn {
  role?: string;
  author?: string;
  text?: string;
  prompt?: string;
  parts?: Array<{ text?: string } | string>;
}

interface GeminiConversation {
  id?: string;
  conversationId?: string;
  title?: string;
  titleUrl?: string;
  header?: string;
  products?: unknown[];
  time?: string | number;
  safeHtmlItem?: Array<{ html?: string }>;
  url?: string;
  createTime?: string | number;
  createdAt?: string | number;
  timestamp?: string | number;
  platform?: string;
  turns?: GeminiTurn[];
  messages?: GeminiTurn[];
  prompt?: string;
}

const TAKEOUT_NOISE_PATTERNS: readonly RegExp[] = [
  /^cleared previous feedback$/i,
  /^gave (positive |negative )?feedback/i,
  /^rated /i,
  /^deleted /i,
  /^used gemini/i,
  /^visited gemini/i,
  /^opened gemini/i,
  /^shared a /i,
  /^created a public link/i,
];

function isTakeoutNoiseTitle(title: string): boolean {
  const trimmed = title.trim();
  return TAKEOUT_NOISE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function isGeminiTakeoutActivity(item: Record<string, unknown>): boolean {
  const header = typeof item.header === 'string' ? item.header.toLowerCase() : '';
  const hasGeminiHeader = header.includes('gemini');
  const hasGeminiProduct =
    Array.isArray(item.products) &&
    item.products.some((p) => typeof p === 'string' && p.toLowerCase().includes('gemini'));
  if (!(hasGeminiHeader || hasGeminiProduct) || typeof item.title !== 'string') {
    return false;
  }
  return !isTakeoutNoiseTitle(item.title);
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractSafeHtmlPreview(items: Array<{ html?: string }> | undefined): string | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  const combined = items
    .map((entry) => (typeof entry?.html === 'string' ? stripHtmlToPlainText(entry.html) : ''))
    .filter((text) => text.length > 0)
    .join('\n\n')
    .trim();
  if (combined.length === 0) return undefined;
  return combined.length > 2400 ? `${combined.slice(0, 2399).trimEnd()}…` : combined;
}

function isGeminiConversation(item: unknown): item is GeminiConversation {
  if (!isRecord(item)) return false;

  // Explicit platform tag or Gemini URL
  if (item.platform === 'gemini') return true;
  if (typeof item.url === 'string' && item.url.includes('gemini.google.com')) return true;

  // Google Takeout My Activity / Gemini Apps MyActivity.json format
  if (isGeminiTakeoutActivity(item)) return true;

  // Exported conversation shape (turns[] or createTime + messages[] without ChatGPT mapping / Claude chat_messages)
  const hasTurns = Array.isArray(item.turns);
  const hasGeminiMessages =
    Array.isArray(item.messages) && ('createTime' in item || 'conversationId' in item);
  const hasPromptActivity = typeof item.prompt === 'string' && ('timestamp' in item || 'createTime' in item);

  return hasTurns || hasGeminiMessages || hasPromptActivity;
}

function extractTurnText(turn: GeminiTurn): string {
  if (typeof turn.text === 'string' && turn.text.trim().length > 0) {
    return turn.text.trim();
  }
  if (typeof turn.prompt === 'string' && turn.prompt.trim().length > 0) {
    return turn.prompt.trim();
  }
  if (Array.isArray(turn.parts)) {
    return turn.parts
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join(' ')
      .trim();
  }
  return '';
}

function extractGeminiSnippet(conv: GeminiConversation, maxLen?: number): string {
  if (typeof conv.prompt === 'string' && conv.prompt.trim().length > 0) {
    return truncateSnippet(conv.prompt, maxLen);
  }

  const list = Array.isArray(conv.turns)
    ? conv.turns
    : Array.isArray(conv.messages)
      ? conv.messages
      : [];

  const userTurn = list.find((t) => {
    const role = (t.role ?? t.author ?? '').toLowerCase();
    return (role === 'user' || role === 'human') && extractTurnText(t).length > 0;
  });

  if (userTurn) {
    return truncateSnippet(extractTurnText(userTurn), maxLen);
  }

  for (const turn of list) {
    const text = extractTurnText(turn);
    if (text.length > 0) {
      return truncateSnippet(text, maxLen);
    }
  }
  return '';
}

export const geminiAdapter: ChatImportAdapter = {
  name: 'gemini-json',
  platform: 'gemini',

  canParse(input: unknown): boolean {
    const list = isRecord(input) && Array.isArray(input.conversations) ? input.conversations : input;
    if (Array.isArray(list)) {
      return list.length > 0 && list.some(isGeminiConversation);
    }
    return isGeminiConversation(list);
  },

  parse(input: unknown, options?: ImportOptions): ChatItem[] {
    const unwrapped = isRecord(input) && Array.isArray(input.conversations) ? input.conversations : input;
    const rawList = Array.isArray(unwrapped) ? unwrapped : [unwrapped];
    const items: ChatItem[] = [];

    for (const raw of rawList) {
      if (!isGeminiConversation(raw)) continue;

      let isCanvas = false;
      let rawTitleStr = typeof raw.title === 'string' ? raw.title.trim() : undefined;
      if (rawTitleStr) {
        if (/^(?:created|updated)\s+gemini\s+canvas\s+titled\s+/i.test(rawTitleStr)) {
          isCanvas = true;
          rawTitleStr = rawTitleStr
            .replace(/^(?:created|updated)\s+gemini\s+canvas\s+titled\s+/i, '')
            .trim();
        } else {
          rawTitleStr = rawTitleStr.replace(/^Prompted\s+/i, '').trim();
        }
      }

      const title = normalizeTitle(rawTitleStr ? truncateSnippet(rawTitleStr, 80) : undefined);
      const createdAt = normalizeTimestamp(
        raw.createTime ?? raw.createdAt ?? raw.timestamp ?? raw.time,
        options?.fallbackDate
      );

      const explicitId =
        typeof raw.id === 'string' && raw.id.trim().length > 0
          ? raw.id.trim()
          : typeof raw.conversationId === 'string' && raw.conversationId.trim().length > 0
            ? raw.conversationId.trim()
            : undefined;

      const rawId = explicitId ?? deterministicId('gemini', `${rawTitleStr ?? title}:${createdAt}`);

      // Only construct a direct jump-back URL when a real URL or real conversation ID exists.
      // Google Takeout MyActivity.json omits Gemini chat IDs, so leaving url empty avoids broken links.
      const url =
        typeof raw.url === 'string' && raw.url.trim().length > 0
          ? raw.url.trim()
          : typeof raw.titleUrl === 'string' && raw.titleUrl.trim().length > 0
            ? raw.titleUrl.trim()
            : explicitId
              ? `https://gemini.google.com/app/${encodeURIComponent(explicitId)}`
              : '';

      const extractedSnippet = extractGeminiSnippet(raw, options?.maxSnippetLength);
      const snippet =
        extractedSnippet.length > 0
          ? extractedSnippet
          : rawTitleStr
            ? truncateSnippet(rawTitleStr, options?.maxSnippetLength)
            : '';

      const previewText = extractSafeHtmlPreview(raw.safeHtmlItem);

      const item: ChatItem = {
        id: rawId,
        platform: 'gemini',
        title,
        url,
        snippet,
        createdAt,
        tags: isCanvas ? ['canvas'] : [],
      };
      if (previewText) {
        item.previewText = previewText;
      }

      items.push(item);
    }

    return items;
  },
};
