import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildProjectContextPrompt,
  buildProjectExportMarkdown,
  computeLibraryInsights,
} from '../src/analytics/index.ts';
import type { ChatItem, ProjectCluster } from '../src/core/models.ts';

const PROJECTS: ProjectCluster[] = [
  { id: 'frontend-ui', name: 'Frontend & UI', description: 'Web UI and extensions', color: '#3B82F6' },
  { id: 'backend-data', name: 'Backend & Data', description: 'Databases and APIs', color: '#10B981' },
  { id: 'personal-life', name: 'Personal & Planning', description: 'Travel and fitness', color: '#F97316' },
];

const CHATS: ChatItem[] = [
  {
    id: 'c1',
    platform: 'chatgpt',
    title: 'IndexedDB in React',
    url: 'https://chatgpt.com/c/c1',
    snippet: 'Using IndexedDB in a React browser dashboard',
    createdAt: '2026-12-05T10:00:00.000Z',
    projectId: 'frontend-ui',
    tags: ['indexeddb', 'react'],
    summary: 'Using IndexedDB in a React browser dashboard',
    starred: true,
  },
  {
    id: 'c2',
    platform: 'claude',
    title: 'IndexedDB Schema Versioning',
    url: 'https://claude.ai/chat/c2',
    snippet: 'Migration strategy for IndexedDB objectStores',
    createdAt: '2026-12-04T10:00:00.000Z',
    projectId: 'backend-data',
    tags: ['indexeddb', 'storage'],
    summary: 'Migration strategy for IndexedDB objectStores',
  },
  {
    id: 'c3',
    platform: 'gemini',
    title: 'Kyoto Travel Notes',
    url: '',
    snippet: '5-day Kyoto itinerary',
    previewText: 'Day 1: Arashiyama bamboo grove early morning.',
    createdAt: '2026-12-03T10:00:00.000Z',
    projectId: 'personal-life',
    tags: ['travel'],
    summary: '5-day Kyoto itinerary',
  },
  {
    id: 'c4',
    platform: 'chatgpt',
    title: 'CSS Light Mode Tokens',
    url: 'https://chatgpt.com/c/c4',
    snippet: 'Warm paper palette for calm dashboards',
    createdAt: '2026-12-02T10:00:00.000Z',
    projectId: 'frontend-ui',
    tags: ['css'],
    summary: 'Warm paper palette for calm dashboards',
  },
];

describe('Library Insights, Crossovers & Project Pack Export', () => {
  it('computes most/least explored topics, platform counts, pinned count, and subject crossovers', () => {
    const insights = computeLibraryInsights(CHATS, PROJECTS);

    assert.equal(insights.totalChats, 4);
    assert.equal(insights.pinnedCount, 1);
    assert.deepEqual(insights.platformCounts, { chatgpt: 2, claude: 1, gemini: 1, other: 0 });
    assert.equal(insights.mostExplored[0]?.project.id, 'frontend-ui');
    assert.equal(insights.mostExplored[0]?.count, 2);
    assert.equal(insights.leastExplored[0]?.count, 1);

    // #indexeddb bridges Frontend & UI + Backend & Data
    assert.equal(insights.crossovers.length, 1);
    assert.equal(insights.crossovers[0]?.tag, 'indexeddb');
    assert.equal(insights.crossovers[0]?.projectIds.length, 2);
  });

  it('builds a clean Markdown Project Pack and copyable context prompt', () => {
    const frontendChats = CHATS.filter((c) => c.projectId === 'frontend-ui');
    const md = buildProjectExportMarkdown(PROJECTS[0]!, frontendChats);

    assert.match(md, /# Frontend & UI — ChatShelf Project Pack/);
    assert.match(md, /## Pinned Highlights/);
    assert.match(md, /IndexedDB in React/);
    assert.match(md, /https:\/\/chatgpt\.com\/c\/c1/);

    const prompt = buildProjectContextPrompt(PROJECTS[0]!, frontendChats);
    assert.match(prompt, /Frontend & UI/);
    assert.match(prompt, /CSS Light Mode Tokens/);
  });
});
