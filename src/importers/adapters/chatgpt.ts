import type { ChatItem } from '../../core/models.ts';
import type { ChatImportAdapter, ImportOptions } from '../types.ts';
import {
  deterministicId,
  isRecord,
  normalizeTimestamp,
  normalizeTitle,
  truncateSnippet,
} from '../utils.ts';

interface ChatGPTNode {
  message?: {
    author?: { role?: string };
    create_time?: number | null;
    content?: {
      parts?: unknown[];
      text?: string;
    };
  } | null;
}

interface ChatGPTConversation {
  id?: string;
  conversation_id?: string;
  title?: string;
  create_time?: number | string;
  url?: string;
  mapping?: Record<string, ChatGPTNode>;
}

function isChatGPTConversation(item: unknown): item is ChatGPTConversation {
  if (!isRecord(item)) return false;
  return isRecord(item.mapping) && ('title' in item || 'create_time' in item || 'conversation_id' in item);
}

function extractChatGPTSnippet(mapping: Record<string, ChatGPTNode> | undefined, maxLen?: number): string {
  if (!mapping) return '';

  const messages: Array<{ role: string; text: string; time: number }> = [];
  for (const node of Object.values(mapping)) {
    const msg = node?.message;
    if (!msg) continue;
    const role = msg.author?.role ?? '';
    if (role === 'system') continue;

    let text = '';
    if (Array.isArray(msg.content?.parts)) {
      text = msg.content.parts
        .filter((part): part is string => typeof part === 'string')
        .join(' ')
        .trim();
    } else if (typeof msg.content?.text === 'string') {
      text = msg.content.text.trim();
    }

    if (text.length > 0) {
      messages.push({
        role,
        text,
        time: typeof msg.create_time === 'number' ? msg.create_time : Number.MAX_SAFE_INTEGER,
      });
    }
  }

  messages.sort((a, b) => a.time - b.time);

  // Prefer the first user prompt for maximum topic signal; fall back to first non-empty message.
  const firstUser = messages.find((m) => m.role === 'user');
  const chosen = firstUser ?? messages[0];
  return chosen ? truncateSnippet(chosen.text, maxLen) : '';
}

export const chatgptAdapter: ChatImportAdapter = {
  name: 'chatgpt-json',
  platform: 'chatgpt',

  canParse(input: unknown): boolean {
    if (Array.isArray(input)) {
      return input.length > 0 && input.some(isChatGPTConversation);
    }
    return isChatGPTConversation(input);
  },

  parse(input: unknown, options?: ImportOptions): ChatItem[] {
    const rawList = Array.isArray(input) ? input : [input];
    const items: ChatItem[] = [];

    for (const raw of rawList) {
      if (!isChatGPTConversation(raw)) continue;

      const title = normalizeTitle(raw.title);
      const createdAt = normalizeTimestamp(raw.create_time, options?.fallbackDate);
      const rawId =
        typeof raw.id === 'string' && raw.id.trim().length > 0
          ? raw.id.trim()
          : typeof raw.conversation_id === 'string' && raw.conversation_id.trim().length > 0
            ? raw.conversation_id.trim()
            : deterministicId('chatgpt', `${title}:${createdAt}`);

      const url =
        typeof raw.url === 'string' && raw.url.trim().length > 0
          ? raw.url.trim()
          : `https://chatgpt.com/c/${encodeURIComponent(rawId)}`;

      const snippet = extractChatGPTSnippet(raw.mapping, options?.maxSnippetLength);

      items.push({
        id: rawId,
        platform: 'chatgpt',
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
