import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MockBatchClassifier, applyClassificationToItems } from '../src/classifier/index.ts';
import { DEMO_CHATS } from '../src/data/demo-chats.ts';
import { searchChats } from '../src/search/index.ts';

describe('Local Search Engine (Ctrl+K & Dashboard)', () => {
  it('ranks title matches above snippet/summary matches and supports multi-word queries', async () => {
    const classifier = new MockBatchClassifier();
    const result = await classifier.classifyBatch(DEMO_CHATS);
    const enriched = applyClassificationToItems(DEMO_CHATS, result);

    const hits = searchChats(enriched, 'postgres index');
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.id, 'demo-gemini-03');

    const ctrlKHits = searchChats(enriched, 'ctrl+k');
    assert.equal(ctrlKHits[0]?.id, 'demo-gpt-01');
  });

  it('filters by platform and projectId and sorts empty query by createdAt descending', async () => {
    const classifier = new MockBatchClassifier();
    const result = await classifier.classifyBatch(DEMO_CHATS);
    const enriched = applyClassificationToItems(DEMO_CHATS, result);

    const claudeOnly = searchChats(enriched, '', { platform: 'claude' });
    assert.ok(claudeOnly.length >= 3);
    assert.ok(claudeOnly.every((c) => c.platform === 'claude'));
    // Most recent first
    assert.ok((claudeOnly[0]?.createdAt ?? '') >= (claudeOnly[1]?.createdAt ?? ''));

    const projectId = enriched[0]?.projectId;
    assert.ok(projectId);
    const projectOnly = searchChats(enriched, '', { projectId });
    assert.ok(projectOnly.length >= 1);
    assert.ok(projectOnly.every((c) => c.projectId === projectId));
  });
});
