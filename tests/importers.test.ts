import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SNIPPET_MAX_LENGTH } from '../src/core/models.ts';
import {
  chatgptAdapter,
  claudeAdapter,
  geminiAdapter,
  markdownAdapter,
  parseChatExport,
} from '../src/importers/index.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string): string =>
  readFileSync(resolve(__dirname, 'fixtures', name), 'utf8');

describe('ChatShelf Importers (Sanitized Mock Fixtures)', () => {
  it('parses ChatGPT conversations.json, preserves url/createdAt, and truncates long snippets', () => {
    const raw = fixture('chatgpt-export.json');
    const items = parseChatExport(raw);

    assert.equal(items.length, 2);

    const [first, second] = items;
    assert.equal(first?.id, 'gpt-conv-101');
    assert.equal(first?.platform, 'chatgpt');
    assert.equal(first?.title, 'Manifest V3 Service Worker Lifecycle');
    assert.equal(first?.url, 'https://chatgpt.com/c/gpt-conv-101');
    assert.equal(first?.createdAt, '2024-11-01T00:00:00.000Z');
    assert.match(first?.snippet ?? '', /Chrome Manifest V3 extension/);
    assert.doesNotMatch(first?.snippet ?? '', /helpful assistant/); // system message skipped

    assert.equal(second?.id, 'gpt-conv-102');
    assert.equal(second?.url, 'https://chatgpt.com/c/gpt-conv-102');
    assert.equal(second?.createdAt, '2024-11-02T00:00:00.000Z');
    assert.ok((second?.snippet.length ?? 0) <= DEFAULT_SNIPPET_MAX_LENGTH);
    assert.ok(second?.snippet.endsWith('…'));
  });

  it('parses Claude conversations.json (both text and content[] blocks)', () => {
    const raw = fixture('claude-export.json');
    const items = parseChatExport(raw);

    assert.equal(items.length, 2);
    assert.equal(items[0]?.id, 'claude-uuid-201');
    assert.equal(items[0]?.platform, 'claude');
    assert.equal(items[0]?.title, 'Strict JSON Schema for Structured Outputs');
    assert.equal(items[0]?.url, 'https://claude.ai/chat/claude-uuid-201');
    assert.equal(items[0]?.createdAt, '2025-11-02T14:30:00.000Z');

    assert.match(items[1]?.snippet ?? '', /5-day Kyoto travel itinerary/);
    assert.equal(items[1]?.url, 'https://claude.ai/chat/claude-uuid-202');
  });

  it('parses Gemini JSON export and constructs jump-back URL when omitted', () => {
    const raw = fixture('gemini-export.json');
    const items = parseChatExport(raw);

    assert.equal(items.length, 2);
    assert.equal(items[0]?.id, 'gem-301');
    assert.equal(items[0]?.platform, 'gemini');
    assert.equal(items[0]?.title, 'Docker Multi-Stage Build Optimization');
    assert.equal(items[0]?.url, 'https://gemini.google.com/app/gem-301');
    assert.equal(items[0]?.createdAt, '2025-11-04T18:00:00.000Z');
    assert.match(items[0]?.snippet ?? '', /Node 22 TypeScript Docker image/);

    assert.equal(items[1]?.id, 'gem-302');
    assert.equal(items[1]?.url, 'https://gemini.google.com/app/gem-302');
    assert.equal(items[1]?.createdAt, '2025-11-05T10:45:00.000Z');
  });

  it('parses multi-document Markdown export with frontmatter and fallback platform/ID', () => {
    const raw = fixture('sample-chats.md');
    const items = parseChatExport(raw);

    assert.equal(items.length, 2);
    assert.equal(items[0]?.id, 'md-chat-401');
    assert.equal(items[0]?.platform, 'claude');
    assert.equal(items[0]?.title, 'IndexedDB Schema Versioning Tips');
    assert.equal(items[0]?.url, 'https://claude.ai/chat/md-chat-401');
    assert.equal(items[0]?.createdAt, '2025-11-06T12:00:00.000Z');
    assert.deepEqual(items[0]?.tags, ['indexeddb', 'storage']);
    assert.match(items[0]?.snippet ?? '', /IndexedDB migrations/);

    assert.equal(items[1]?.platform, 'other');
    assert.match(items[1]?.id ?? '', /^other-[0-9a-f]{8}$/);
    assert.equal(items[1]?.createdAt, '2025-11-07T08:20:00.000Z');
  });

  it('deduplicates repeated chat IDs and returns empty array for blank input', () => {
    const parsed = JSON.parse(fixture('claude-export.json')) as unknown[];
    const duplicated = [...parsed, parsed[0]];
    const items = parseChatExport(duplicated);
    assert.equal(items.length, 2);
    assert.deepEqual(parseChatExport('   '), []);
  });

  it('keeps platform adapters isolated so one format does not match another', () => {
    const gpt = JSON.parse(fixture('chatgpt-export.json'));
    const claude = JSON.parse(fixture('claude-export.json'));
    const gemini = JSON.parse(fixture('gemini-export.json'));

    assert.equal(chatgptAdapter.canParse(gpt), true);
    assert.equal(claudeAdapter.canParse(gpt), false);
    assert.equal(geminiAdapter.canParse(gpt), false);

    assert.equal(claudeAdapter.canParse(claude), true);
    assert.equal(chatgptAdapter.canParse(claude), false);

    assert.equal(geminiAdapter.canParse(gemini), true);
    assert.equal(chatgptAdapter.canParse(gemini), false);
    assert.equal(markdownAdapter.canParse(fixture('chatgpt-export.json')), false);
  });

  it('parses Google Takeout MyActivity.json Gemini Apps entries and filters UI noise', () => {
    const takeout = [
      {
        header: 'Gemini Apps',
        title: 'Cleared previous feedback',
        time: '2025-11-08T16:40:00.000Z',
        products: ['Gemini Apps'],
      },
      {
        header: 'Gemini Apps',
        title: 'Gave positive feedback',
        time: '2025-11-08T16:42:00.000Z',
        products: ['Gemini Apps'],
      },
      {
        header: 'Gemini Apps',
        title: 'Prompted Explain how IndexedDB transactions commit automatically',
        time: '2025-11-08T16:45:00.000Z',
        products: ['Gemini Apps'],
        safeHtmlItem: [
          {
            html: '<p>IndexedDB transactions <b>auto-commit</b> when no more requests are queued.</p>',
          },
        ],
      },
    ];
    const items = parseChatExport(takeout);
    assert.equal(items.length, 1);
    assert.equal(items[0]?.platform, 'gemini');
    assert.equal(items[0]?.title, 'Explain how IndexedDB transactions commit automatically');
    assert.equal(items[0]?.url, ''); // No fake gemini-xxxx URL
    assert.equal(items[0]?.createdAt, '2025-11-08T16:45:00.000Z');
    assert.match(items[0]?.snippet ?? '', /IndexedDB transactions/);
    assert.match(items[0]?.previewText ?? '', /auto-commit/);
    assert.doesNotMatch(items[0]?.previewText ?? '', /<p>/);
  });

  it('parses quick-capture sidebar grabs and preserves real direct ChatGPT, Claude, and Gemini URLs', () => {
    const payload = {
      source: 'chatshelf-quick-capture',
      items: [
        { title: 'Docker Build Tips', url: 'https://chatgpt.com/c/abc12345' },
        { title: 'Cold Brew Branding', url: 'https://gemini.google.com/app/9f8e7d6c5b4a' },
        { title: 'React Hooks Guide', url: 'https://claude.ai/chat/uuid-9999' },
      ],
    };
    const items = parseChatExport(payload);
    assert.equal(items.length, 3);
    assert.equal(items[0]?.platform, 'chatgpt');
    assert.equal(items[0]?.url, 'https://chatgpt.com/c/abc12345');
    assert.equal(items[1]?.platform, 'gemini');
    assert.equal(items[1]?.url, 'https://gemini.google.com/app/9f8e7d6c5b4a');
    assert.equal(items[2]?.platform, 'claude');
    assert.equal(items[2]?.url, 'https://claude.ai/chat/uuid-9999');
  });

  it('throws on unrecognized JSON payloads', () => {
    assert.throws(() => parseChatExport({ unrelated: true }), /Unsupported or unrecognized/);
  });
});
