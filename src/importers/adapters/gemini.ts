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
  url?: string;
  createTime?: string | number;
  createdAt?: string | number;
  timestamp?: string | number;
  platform?: string;
  turns?: GeminiTurn[];
  messages?: GeminiTurn[];
  prompt?: string;
}

function isGeminiConversation(item: unknown): item is GeminiConversation {
  if (!isRecord(item)) return false;

  // Explicit platform tag or Gemini URL
  if (item.platform === 'gemini') return true;
  if (typeof item.url === 'string' && item.url.includes('gemini.google.com')) return true;

  // Gemini Takeout / exported conversation shape (turns[] or createTime + messages[] without ChatGPT mapping / Claude chat_messages)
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

      const title = normalizeTitle(raw.title);
      const createdAt = normalizeTimestamp(
        raw.createTime ?? raw.createdAt ?? raw.timestamp,
        options?.fallbackDate
      );

      const rawId =
        typeof raw.id === 'string' && raw.id.trim().length > 0
          ? raw.id.trim()
          : typeof raw.conversationId === 'string' && raw.conversationId.trim().length > 0
            ? raw.conversationId.trim()
            : deterministicId('gemini', `${title}:${createdAt}`);

      const url =
        typeof raw.url === 'string' && raw.url.trim().length > 0
          ? raw.url.trim()
          : `https://gemini.google.com/app/${encodeURIComponent(rawId)}`;

      const snippet = extractGeminiSnippet(raw, options?.maxSnippetLength);

      items.push({
        id: rawId,
        platform: 'gemini',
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
