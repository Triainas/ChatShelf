import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MockBatchClassifier } from '../src/classifier/index.ts';
import { DEMO_CHATS } from '../src/data/demo-chats.ts';
import { MemoryChatStore } from '../src/storage/index.ts';

describe('Local Storage & Demo Dataset', () => {
  it('stores chats, applies batch classification, and preserves url and createdAt', async () => {
    const store = new MemoryChatStore();
    await store.upsertChats(DEMO_CHATS.map((c) => ({ ...c, tags: [...c.tags] })));

    const initial = await store.getAllChats();
    assert.equal(initial.length, 12);

    const classifier = new MockBatchClassifier();
    const classification = await classifier.classifyBatch(initial);
    await store.applyClassificationResult(classification);

    const projects = await store.getAllProjects();
    assert.ok(projects.length >= 6 && projects.length <= 12);

    const updated = await store.getAllChats();
    assert.equal(updated.length, 12);

    for (const orig of DEMO_CHATS) {
      const saved = await store.getChatById(orig.id);
      assert.ok(saved);
      assert.equal(saved.url, orig.url);
      assert.equal(saved.createdAt, orig.createdAt);
      assert.ok(saved.projectId);
      assert.ok(saved.summary);
      assert.ok(saved.tags.length >= 1);
    }

    await store.clearAll();
    assert.deepEqual(await store.getAllChats(), []);
    assert.deepEqual(await store.getAllProjects(), []);
  });
});
