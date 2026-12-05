import { PLATFORMS, type ChatItem, type Platform } from '../../core/models.ts';
import type { ChatImportAdapter, ImportOptions } from '../types.ts';
import {
  deterministicId,
  normalizeTimestamp,
  normalizeTitle,
  truncateSnippet,
} from '../utils.ts';

interface ParsedFrontmatter {
  meta: Record<string, string>;
  body: string;
}

function parseFrontmatter(block: string): ParsedFrontmatter {
  const match = block.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: block };
  }

  const meta: Record<string, string> = {};
  const lines = (match[1] ?? '').split(/\r?\n/);
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (key.length > 0) {
      meta[key] = val;
    }
  }
  return { meta, body: match[2] ?? '' };
}

function inferPlatform(metaPlatform: string | undefined, url: string, fallback?: Platform): Platform {
  const normalized = metaPlatform?.toLowerCase();
  if (normalized && (PLATFORMS as readonly string[]).includes(normalized)) {
    return normalized as Platform;
  }
  if (url.includes('chatgpt.com') || url.includes('chat.openai.com')) return 'chatgpt';
  if (url.includes('claude.ai')) return 'claude';
  if (url.includes('gemini.google.com')) return 'gemini';
  return fallback ?? 'other';
}

function extractBodySnippet(body: string, maxLen?: number): string {
  // Strip top-level H1 heading if present
  const withoutH1 = body.replace(/^#\s+.*$/m, '').trim();
  // Prefer the first "User:" or "**User**:" section if present
  const userMatch = withoutH1.match(/(?:^|\n)(?:\*\*|##\s*)?(?:User|Human)(?:\*\*)?:\s*([^\n]+(?:\n(?!\*\*(?:Assistant|Claude|ChatGPT|Gemini|Model)\*\*:)[^\n]+)*)/i);
  const text = userMatch?.[1] ?? withoutH1;
  return truncateSnippet(text, maxLen);
}

/**
 * Splits multi-conversation Markdown separated by `\n===\n` or multiple frontmatter blocks,
 * or parses a single Markdown conversation export.
 */
function splitMarkdownDocuments(raw: string): string[] {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return [];

  if (/^===$/m.test(trimmed)) {
    return trimmed
      .split(/\r?\n===\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  return [trimmed];
}

export const markdownAdapter: ChatImportAdapter = {
  name: 'markdown',
  platform: 'other',

  canParse(input: unknown): boolean {
    if (typeof input !== 'string') return false;
    const trimmed = input.trim();
    if (trimmed.length === 0) return false;
    // Reject obvious JSON payloads so JSON adapters handle them
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) return false;
    return true;
  },

  parse(input: unknown, options?: ImportOptions): ChatItem[] {
    if (typeof input !== 'string') return [];

    const docs = splitMarkdownDocuments(input);
    const items: ChatItem[] = [];

    for (const doc of docs) {
      const { meta, body } = parseFrontmatter(doc);
      const headingMatch = body.match(/^#\s+(.+)$/m);
      const title = normalizeTitle(meta.title ?? headingMatch?.[1]);
      const url = meta.url?.trim() ?? '';
      const createdAt = normalizeTimestamp(
        meta.createdat ?? meta.created_at ?? meta.date,
        options?.fallbackDate
      );
      const platform = inferPlatform(meta.platform, url, options?.platform);
      const id =
        meta.id && meta.id.trim().length > 0
          ? meta.id.trim()
          : deterministicId(platform, `${title}:${createdAt}:${url}`);

      const snippet = extractBodySnippet(body, options?.maxSnippetLength);

      const tags = meta.tags
        ? meta.tags
            .replace(/^\[|\]$/g, '')
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter((t) => t.length > 0)
        : [];

      items.push({
        id,
        platform,
        title,
        url,
        snippet,
        createdAt,
        tags,
      });
    }

    return items;
  },
};
