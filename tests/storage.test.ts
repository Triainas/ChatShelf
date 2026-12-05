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

  it('preserves locked manual project/tag edits across re-clustering and detaches chats on deleteProject', async () => {
    const store = new MemoryChatStore();
    await store.upsertChats(DEMO_CHATS.slice(0, 2).map((c) => ({ ...c, tags: [...c.tags] })));

    const customProject = {
      id: 'video-marketing',
      name: 'Video & Marketing',
      description: 'Demo scripts and launch assets',
      color: '#EC4899',
    };
    await store.upsertProjects([customProject]);

    const first = (await store.getAllChats())[0]!;
    await store.updateChat({
      ...first,
      projectId: customProject.id,
      tags: ['demo-video'],
      locked: true,
    });

    const classifier = new MockBatchClassifier();
    const all = await store.getAllChats();
    const result = await classifier.classifyBatch(all);
    await store.applyClassificationResult(result);

    // Locked chat keeps its custom project and tag, and custom project is preserved
    const afterRecluster = await store.getChatById(first.id);
    assert.equal(afterRecluster?.projectId, 'video-marketing');
    assert.deepEqual(afterRecluster?.tags, ['demo-video']);
    const projectsAfter = await store.getAllProjects();
    assert.ok(projectsAfter.some((p) => p.id === 'video-marketing'));

    // Deleting the project detaches the chat without deleting it
    await store.deleteProject('video-marketing');
    const afterDelete = await store.getChatById(first.id);
    assert.ok(afterDelete);
    assert.equal(afterDelete.projectId, undefined);
  });
});
