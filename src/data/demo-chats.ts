import type { ChatItem } from '../core/models.ts';

/**
 * 100% synthetic, sanitized demo conversations spanning ChatGPT, Claude, Gemini, and Markdown
 * so visitors can try ChatShelf immediately with one click before importing their own exports.
 */
export const DEMO_CHATS: readonly ChatItem[] = [
  {
    id: 'demo-gpt-01',
    platform: 'chatgpt',
    title: 'Manifest V3 Ctrl+K Command Palette',
    url: 'https://chatgpt.com/c/demo-gpt-01',
    snippet:
      'How do I wire a fast Ctrl+K keyboard command in a Chrome Manifest V3 extension and React UI without polling background scripts?',
    createdAt: '2026-12-04T18:20:00.000Z',
    tags: [],
  },
  {
    id: 'demo-claude-02',
    platform: 'claude',
    title: 'Strict JSON Schema for Structured LLM Outputs',
    url: 'https://claude.ai/chat/demo-claude-02',
    snippet:
      'Design a strict JSON Schema with additionalProperties false for batch classifying conversation titles and snippets into 8-12 smart projects.',
    createdAt: '2026-12-04T15:10:00.000Z',
    tags: [],
  },
  {
    id: 'demo-gemini-03',
    platform: 'gemini',
    title: 'Postgres Composite Index vs Table Partitioning',
    url: 'https://gemini.google.com/app/demo-gemini-03',
    snippet:
      'Our PostgreSQL events table has 40M rows queried by tenant_id and created_at DESC. Compare composite B-tree index performance vs monthly partitioning.',
    createdAt: '2026-12-03T21:45:00.000Z',
    tags: [],
  },
  {
    id: 'demo-gpt-04',
    platform: 'chatgpt',
    title: 'Docker Multi-Stage Node 22 CI Caching',
    url: 'https://chatgpt.com/c/demo-gpt-04',
    snippet:
      'Shrink a Node 22 TypeScript Docker image with multi-stage builds and GitHub Actions layer caching for faster CI deploy pipelines.',
    createdAt: '2026-12-03T11:30:00.000Z',
    tags: [],
  },
  {
    id: 'demo-claude-05',
    platform: 'claude',
    title: 'Reddit Show-and-Tell Launch Post Draft',
    url: 'https://claude.ai/chat/demo-claude-05',
    snippet:
      'Help me draft a concise, non-salesy Reddit launch post and product roadmap explaining why a local-first cross-LLM chat organizer matters.',
    createdAt: '2026-12-02T16:05:00.000Z',
    tags: [],
  },
  {
    id: 'demo-gemini-06',
    platform: 'gemini',
    title: 'Kyoto 5-Day Autumn Travel Itinerary',
    url: 'https://gemini.google.com/app/demo-gemini-06',
    snippet:
      'Plan a relaxed 5-day Kyoto travel itinerary balancing early morning temples, regional rail passes, hotel areas, and local ramen spots.',
    createdAt: '2026-12-01T19:40:00.000Z',
    tags: [],
  },
  {
    id: 'demo-claude-07',
    platform: 'claude',
    title: 'IndexedDB Schema Versioning Without Heavy ORMs',
    url: 'https://claude.ai/chat/demo-claude-07',
    snippet:
      'What is the cleanest pattern for IndexedDB objectStore migrations and local database schema versioning in a privacy-first web app?',
    createdAt: '2026-11-30T14:12:00.000Z',
    tags: [],
  },
  {
    id: 'demo-gpt-08',
    platform: 'chatgpt',
    title: 'System Design Interview Study Plan',
    url: 'https://chatgpt.com/c/demo-gpt-08',
    snippet:
      'Create a 3-week system design interview study plan covering rate limiters, distributed caches, and algorithm tradeoffs.',
    createdAt: '2026-11-29T09:50:00.000Z',
    tags: [],
  },
  {
    id: 'demo-gemini-09',
    platform: 'gemini',
    title: 'SaaS Pricing & Runway Spreadsheet Formulas',
    url: 'https://gemini.google.com/app/demo-gemini-09',
    snippet:
      'Write clean spreadsheet formulas for tracking monthly budget, cloud cost breakdown, pricing tiers, and 18-month startup runway.',
    createdAt: '2026-11-28T17:25:00.000Z',
    tags: [],
  },
  {
    id: 'demo-other-10',
    platform: 'other',
    title: 'CSS Grid Dashboard Layout & Dark Mode Tokens',
    url: 'https://example.com/notes/css-grid-dashboard',
    snippet:
      'Design a responsive React CSS Grid layout with a collapsible sidebar, crisp dark mode contrast tokens, and accessible focus rings.',
    createdAt: '2026-11-27T13:00:00.000Z',
    tags: ['css'],
  },
  {
    id: 'demo-claude-11',
    platform: 'claude',
    title: 'Prompt Token Budget Optimization Tips',
    url: 'https://claude.ai/chat/demo-claude-11',
    snippet:
      'Compare truncating snippets to 280 characters vs sending embeddings when batch-clustering 200 LLM chats with minimal token cost.',
    createdAt: '2026-11-26T20:15:00.000Z',
    tags: [],
  },
  {
    id: 'demo-gpt-12',
    platform: 'chatgpt',
    title: '30-Minute Kettlebell Workout Routine',
    url: 'https://chatgpt.com/c/demo-gpt-12',
    snippet:
      'Build a balanced 30-minute home kettlebell fitness routine focusing on posture, mobility, and strength three days a week.',
    createdAt: '2026-11-25T07:45:00.000Z',
    tags: [],
  },
];
