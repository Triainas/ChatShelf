import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  applyClassificationToItems,
  BATCH_CLASSIFICATION_JSON_SCHEMA,
  buildClassificationPrompt,
  MockBatchClassifier,
  parseAndValidateClassificationResult,
  toClassificationInput,
  validateBatchClassificationResult,
} from '../src/classifier/index.ts';
import { sanitizeLlmJson } from '../src/classifier/live-classifier.ts';
import type { ChatItem } from '../src/core/models.ts';
import { parseChatExport } from '../src/importers/index.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string): string =>
  readFileSync(resolve(__dirname, 'fixtures', name), 'utf8');

function loadAllSyntheticChats(): ChatItem[] {
  return [
    ...parseChatExport(fixture('chatgpt-export.json')),
    ...parseChatExport(fixture('claude-export.json')),
    ...parseChatExport(fixture('gemini-export.json')),
    ...parseChatExport(fixture('sample-chats.md')),
  ];
}

describe('Batch Classification Prompt, Schema & MockClassifier', () => {
  it('projects only minimal metadata (id, platform, title, bounded snippet) and strips url/createdAt', () => {
    const chats = loadAllSyntheticChats();
    const projected = toClassificationInput(chats, 120);

    assert.equal(projected.length, chats.length);
    for (const item of projected) {
      assert.deepEqual(Object.keys(item).sort(), ['id', 'platform', 'snippet', 'title']);
      assert.ok(item.snippet.length <= 120);
      assert.equal('url' in item, false);
      assert.equal('createdAt' in item, false);
    }
  });

  it('builds a prompt with strict JSON schema and bounded payload', () => {
    const chats = loadAllSyntheticChats();
    const built = buildClassificationPrompt(chats, {
      minProjects: 8,
      maxProjects: 12,
      existingProjects: [
        { id: 'frontend-ui', name: 'Frontend & UI', description: 'Web UI and extensions' },
      ],
    });

    assert.match(built.systemPrompt, /between 8 and 8/); // capped to input length (8)
    assert.match(built.userPrompt, /frontend-ui/);
    assert.doesNotMatch(built.userPrompt, /https:\/\/chatgpt\.com\/c\//);
    assert.equal(built.jsonSchema, BATCH_CLASSIFICATION_JSON_SCHEMA);
    assert.equal(built.inputItems.length, 8);
  });

  it('runs MockBatchClassifier end-to-end and merges results while preserving url and createdAt', async () => {
    const chats = loadAllSyntheticChats();
    const classifier = new MockBatchClassifier();

    const result = await classifier.classifyBatch(chats);
    const validation = validateBatchClassificationResult(
      result,
      chats.map((c) => c.id)
    );

    assert.equal(validation.valid, true);
    assert.deepEqual(validation.errors, []);
    assert.ok(result.projects.length >= 4 && result.projects.length <= 12);
    assert.equal(result.assignments.length, chats.length);

    const enriched = applyClassificationToItems(chats, result);
    assert.equal(enriched.length, chats.length);

    for (let i = 0; i < chats.length; i++) {
      const original = chats[i]!;
      const updated = enriched[i]!;
      assert.equal(updated.id, original.id);
      assert.equal(updated.url, original.url);
      assert.equal(updated.createdAt, original.createdAt);
      assert.ok(updated.projectId);
      assert.ok(updated.tags.length >= 1);
      assert.ok(updated.summary);
      assert.doesNotMatch(updated.summary, /\n/);
    }
  });

  it('rejects invalid classification payloads (missing chatId, bad projectId, multiline summary, extra keys)', () => {
    const badPayload = {
      projects: [
        {
          id: 'frontend-ui',
          name: 'Frontend & UI',
          description: 'Web UI tasks',
          color: '#3B82F6',
        },
      ],
      assignments: [
        {
          chatId: 'gpt-conv-101',
          projectId: 'nonexistent-project',
          tags: ['INVALID TAG'],
          summary: 'Line one\nLine two',
          extraField: 'not allowed',
        },
      ],
      unexpectedRoot: true,
    };

    const validation = validateBatchClassificationResult(badPayload, ['gpt-conv-101', 'gpt-conv-102']);
    assert.equal(validation.valid, false);
    assert.ok(validation.errors.length >= 5);
    assert.throws(
      () => parseAndValidateClassificationResult(JSON.stringify(badPayload)),
      /Invalid BatchClassificationResult/
    );
  });

  it('does not repeat Title: Title in summary when snippet equals title (e.g. Takeout prompts)', async () => {
    const classifier = new MockBatchClassifier();
    const item: ChatItem = {
      id: 'takeout-1',
      platform: 'gemini',
      title: 'What could be good names for the app',
      url: 'https://gemini.google.com/app/takeout-1',
      snippet: 'What could be good names for the app',
      createdAt: '2026-12-05T10:00:00.000Z',
      tags: [],
    };
    const result = await classifier.classifyBatch([item]);
    assert.equal(result.assignments[0]?.summary, 'What could be good names for the app');
  });

  it('handles ultra-short 1-3 character prompts without failing schema minLength(4)', async () => {
    const classifier = new MockBatchClassifier();
    const shortItems: ChatItem[] = [
      {
        id: 'short-1',
        platform: 'gemini',
        title: 'ok',
        url: 'https://gemini.google.com/app/short-1',
        snippet: 'ok',
        createdAt: '2026-12-05T10:00:00.000Z',
        tags: [],
      },
      {
        id: 'short-2',
        platform: 'gemini',
        title: '?',
        url: 'https://gemini.google.com/app/short-2',
        snippet: '?',
        createdAt: '2026-12-05T10:01:00.000Z',
        tags: [],
      },
    ];
    const result = await classifier.classifyBatch(shortItems);
    assert.equal(result.assignments.length, 2);
    assert.ok((result.assignments[0]?.summary.length ?? 0) >= 4);
    assert.ok((result.assignments[1]?.summary.length ?? 0) >= 4);
  });

  it('uses whole-word matching (beverage != rag) and classifies Canvas & Greek prompts accurately', async () => {
    const rawTakeout = [
      {
        header: 'Gemini Apps',
        title: 'Created Gemini Canvas titled Investment Insights Report',
        time: '2026-11-16T10:00:00.000Z',
        products: ['Gemini Apps'],
      },
      {
        header: 'Gemini Apps',
        title: 'Prompted I want to create a logo for my cold beverage company Nus',
        time: '2026-11-17T10:00:00.000Z',
        products: ['Gemini Apps'],
      },
      {
        header: 'Gemini Apps',
        title: 'Prompted Γράψε ένα ακριβές shot-by-shot script 20 δευτερολέπτων για το demo video',
        time: '2026-11-18T10:00:00.000Z',
        products: ['Gemini Apps'],
      },
    ];

    const parsed = parseChatExport(rawTakeout);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0]?.title, 'Investment Insights Report');
    assert.deepEqual(parsed[0]?.tags, ['canvas']);

    const classifier = new MockBatchClassifier();
    const result = await classifier.classifyBatch(parsed);
    const byId = new Map(result.assignments.map((a) => [a.chatId, a]));

    assert.equal(byId.get(parsed[0]!.id)?.projectId, 'finance-investing');
    assert.equal(byId.get(parsed[1]!.id)?.projectId, 'business-marketing');
    assert.equal(byId.get(parsed[1]!.id)?.tags.includes('rag'), false);
    assert.equal(byId.get(parsed[2]!.id)?.projectId, 'content-video');
  });

  it('sanitizes minor LLM JSON quirks (uppercase tags, multiline summary, dropped chat) before strict validation', () => {
    const chunk: ChatItem[] = [
      {
        id: 'llm-1',
        platform: 'gemini',
        title: 'Greek Demo Script',
        url: '',
        snippet: 'Write a 20s video script',
        createdAt: '2026-12-05T10:00:00.000Z',
        tags: [],
      },
      {
        id: 'llm-2',
        platform: 'gemini',
        title: 'App Naming Ideas',
        url: '',
        snippet: 'Brainstorm names for my app',
        createdAt: '2026-12-05T10:05:00.000Z',
        tags: [],
      },
    ];

    const messyLlmResponse = JSON.stringify({
      projects: [
        {
          id: 'Video & Marketing',
          name: 'Video & Marketing',
          description: 'Scripts and branding',
          color: 'not-a-hex',
        },
      ],
      assignments: [
        {
          chatId: 'llm-1',
          projectId: 'Video & Marketing',
          tags: ['Video Script', 'DEMO'],
          summary: 'Line 1\nLine 2',
        },
      ],
    });

    const sanitized = sanitizeLlmJson(messyLlmResponse, chunk);
    const validated = parseAndValidateClassificationResult(
      sanitized,
      chunk.map((c) => c.id)
    );
    assert.equal(validated.projects[0]?.id, 'video-marketing');
    assert.equal(validated.assignments.length, 2);
    assert.deepEqual(validated.assignments[0]?.tags, ['video-script', 'demo']);
    assert.doesNotMatch(validated.assignments[0]?.summary ?? '', /\n/);
  });
});
