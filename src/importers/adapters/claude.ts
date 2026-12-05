import type { ChatItem } from '../../core/models.ts';
import type { ChatImportAdapter, ImportOptions } from '../types.ts';
import {
  deterministicId,
  isRecord,
  normalizeTimestamp,
  normalizeTitle,
  truncateSnippet,
} from '../utils.ts';

interface ClaudeMessage {
  sender?: string;
  text?: string;
  content?: Array<{ type?: string; text?: string }>;
  created_at?: string;
}

interface ClaudeConversation {
  uuid?: string;
  name?: string;
  summary?: string;
  created_at?: string | number;
  url?: string;
  chat_messages?: ClaudeMessage[];
}

function isClaudeConversation(item: unknown): item is ClaudeConversation {
  if (!isRecord(item)) return false;
  return Array.isArray(item.chat_messages) && ('uuid' in item || 'name' in item);
}

function extractMessageText(msg: ClaudeMessage): string {
  if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
    return msg.text.trim();
  }
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((block) => (typeof block?.text === 'string' ? block.text : ''))
      .join(' ')
      .trim();
  }
  return '';
}

function extractClaudeSnippet(messages: ClaudeMessage[] | undefined, maxLen?: number): string {
  if (!Array.isArray(messages) || messages.length === 0) return '';

  const humanMsg = messages.find(
    (m) => (m.sender === 'human' || m.sender === 'user') && extractMessageText(m).length > 0
  );
  if (humanMsg) {
    return truncateSnippet(extractMessageText(humanMsg), maxLen);
  }

  for (const msg of messages) {
    const text = extractMessageText(msg);
    if (text.length > 0) {
      return truncateSnippet(text, maxLen);
    }
  }
  return '';
}

export const claudeAdapter: ChatImportAdapter = {
  name: 'claude-json',
  platform: 'claude',

  canParse(input: unknown): boolean {
    if (Array.isArray(input)) {
      return input.length > 0 && input.some(isClaudeConversation);
    }
    return isClaudeConversation(input);
  },

  parse(input: unknown, options?: ImportOptions): ChatItem[] {
    const rawList = Array.isArray(input) ? input : [input];
    const items: ChatItem[] = [];

    for (const raw of rawList) {
      if (!isClaudeConversation(raw)) continue;

      const title = normalizeTitle(raw.name);
      const createdAt = normalizeTimestamp(raw.created_at, options?.fallbackDate);
      const rawId =
        typeof raw.uuid === 'string' && raw.uuid.trim().length > 0
          ? raw.uuid.trim()
          : deterministicId('claude', `${title}:${createdAt}`);

      const url =
        typeof raw.url === 'string' && raw.url.trim().length > 0
          ? raw.url.trim()
          : `https://claude.ai/chat/${encodeURIComponent(rawId)}`;

      const snippet = extractClaudeSnippet(raw.chat_messages, options?.maxSnippetLength);

      const item: ChatItem = {
        id: rawId,
        platform: 'claude',
        title,
        url,
        snippet,
        createdAt,
        tags: [],
      };

      if (typeof raw.summary === 'string' && raw.summary.trim().length > 0) {
        item.summary = truncateSnippet(raw.summary, 160);
      }

      items.push(item);
    }

    return items;
  },
};
