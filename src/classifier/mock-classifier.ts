import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../core/models.ts';
import { truncateSnippet } from '../importers/utils.ts';
import { toClassificationInput } from './prompt.ts';
import { validateBatchClassificationResult } from './schema.ts';
import type { BatchClassifier, ClassificationPromptOptions } from './types.ts';

interface HeuristicBucket {
  id: string;
  name: string;
  description: string;
  color: string;
  keywords: string[];
}

const DEFAULT_BUCKETS: readonly HeuristicBucket[] = [
  {
    id: 'frontend-ui',
    name: 'Frontend & UI',
    description: 'Web interfaces, CSS layouts, Chrome extensions, and component architecture.',
    color: '#3B82F6',
    keywords: ['react', 'css', 'html', 'ui', 'chrome', 'extension', 'manifest', 'tailwind', 'dom', 'ctrl+k'],
  },
  {
    id: 'backend-data',
    name: 'Backend & Data',
    description: 'APIs, databases, SQL tuning, schemas, and server-side architecture.',
    color: '#10B981',
    keywords: ['sql', 'postgres', 'database', 'api', 'indexeddb', 'schema', 'query', 'backend', 'cache', 'redis'],
  },
  {
    id: 'ai-llm-tooling',
    name: 'AI & LLM Tooling',
    description: 'Prompt engineering, structured outputs, embeddings, and AI workflows.',
    color: '#8B5CF6',
    keywords: ['llm', 'prompt', 'json', 'embedding', 'claude', 'chatgpt', 'gemini', 'agent', 'token', 'rag'],
  },
  {
    id: 'devops-infra',
    name: 'DevOps & Infrastructure',
    description: 'CI/CD pipelines, Docker, Linux, Git workflows, and cloud deployments.',
    color: '#F59E0B',
    keywords: ['docker', 'git', 'github', 'ci', 'deploy', 'linux', 'bash', 'kubernetes', 'terraform', 'aws'],
  },
  {
    id: 'product-writing',
    name: 'Product & Writing',
    description: 'Specs, roadmaps, documentation, emails, and communication drafts.',
    color: '#EC4899',
    keywords: ['roadmap', 'spec', 'prd', 'email', 'blog', 'draft', 'pitch', 'docs', 'readme', 'launch'],
  },
  {
    id: 'career-learning',
    name: 'Career & Learning',
    description: 'Interview prep, study plans, algorithms, and skill development.',
    color: '#06B6D4',
    keywords: ['interview', 'resume', 'algorithm', 'study', 'learn', 'book', 'course', 'career', 'system design'],
  },
  {
    id: 'finance-ops',
    name: 'Finance & Operations',
    description: 'Budgets, pricing, taxes, spreadsheets, and personal finance.',
    color: '#84CC16',
    keywords: ['budget', 'tax', 'pricing', 'invoice', 'finance', 'spreadsheet', 'cost', 'runway'],
  },
  {
    id: 'personal-life',
    name: 'Personal & Planning',
    description: 'Travel itineraries, fitness, recipes, and everyday planning.',
    color: '#F97316',
    keywords: ['travel', 'trip', 'flight', 'recipe', 'workout', 'fitness', 'itinerary', 'hotel'],
  },
  {
    id: 'general-research',
    name: 'General Research',
    description: 'Exploratory questions and miscellaneous cross-topic conversations.',
    color: '#64748B',
    keywords: [],
  },
];

function extractTags(text: string, bucketId: string, matchedKeywords: string[]): string[] {
  const tags = new Set<string>();

  for (const kw of matchedKeywords) {
    const slug = kw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (slug.length >= 2 && slug.length <= 32) {
      tags.add(slug);
    }
    if (tags.size >= 3) break;
  }

  if (tags.size === 0) {
    tags.add(bucketId);
  }

  return Array.from(tags).slice(0, 4);
}

function buildOneLineSummary(title: string, snippet: string): string {
  const cleanTitle = title.replace(/[\r\n]+/g, ' ').trim();
  const cleanSnippet = snippet.replace(/[\r\n]+/g, ' ').trim();

  let candidate: string;
  if (cleanSnippet.length === 0) {
    candidate = cleanTitle.length > 0 ? `Discussion about ${cleanTitle}.` : 'Untitled conversation.';
  } else {
    const normalizedTitle = cleanTitle.replace(/…$/, '').toLowerCase();
    const normalizedSnippet = cleanSnippet.toLowerCase();
    if (
      normalizedSnippet === normalizedTitle ||
      (normalizedTitle.length >= 8 && normalizedSnippet.startsWith(normalizedTitle))
    ) {
      candidate = cleanSnippet;
    } else {
      candidate = `${cleanTitle}: ${cleanSnippet}`;
    }
  }

  if (candidate.length < 4) {
    candidate = `Short prompt: "${candidate}"`;
  }

  return truncateSnippet(candidate, 160);
}

/**
 * Deterministic, offline-only classifier for local testing and development
 * before wiring a live LLM API provider.
 */
export class MockBatchClassifier implements BatchClassifier {
  readonly name = 'mock-heuristic-classifier';

  async classifyBatch(
    items: readonly ChatItem[],
    options?: ClassificationPromptOptions
  ): Promise<BatchClassificationResult> {
    if (items.length === 0) {
      throw new Error('Cannot classify an empty batch of ChatItems.');
    }

    const projected = toClassificationInput(items, options?.maxSnippetLength);
    const usedBuckets = new Map<string, ProjectCluster>();
    const assignments: BatchClassificationResult['assignments'] = [];

    for (const item of projected) {
      const haystack = `${item.title} ${item.snippet}`.toLowerCase();
      let bestBucket: HeuristicBucket = DEFAULT_BUCKETS[DEFAULT_BUCKETS.length - 1]!;
      let bestMatches: string[] = [];

      for (const bucket of DEFAULT_BUCKETS) {
        if (bucket.keywords.length === 0) continue;
        const matches = bucket.keywords.filter((kw) => haystack.includes(kw));
        if (matches.length > bestMatches.length) {
          bestMatches = matches;
          bestBucket = bucket;
        }
      }

      if (!usedBuckets.has(bestBucket.id)) {
        usedBuckets.set(bestBucket.id, {
          id: bestBucket.id,
          name: bestBucket.name,
          description: bestBucket.description,
          color: bestBucket.color,
        });
      }

      assignments.push({
        chatId: item.id,
        projectId: bestBucket.id,
        tags: extractTags(haystack, bestBucket.id, bestMatches),
        summary: buildOneLineSummary(item.title, item.snippet),
      });
    }

    const result: BatchClassificationResult = {
      projects: Array.from(usedBuckets.values()),
      assignments,
    };

    const validation = validateBatchClassificationResult(
      result,
      items.map((i) => i.id)
    );
    if (!validation.valid) {
      throw new Error(`MockBatchClassifier produced invalid output: ${validation.errors.join('; ')}`);
    }

    return result;
  }
}

/**
 * Pure helper that merges a validated `BatchClassificationResult` back onto `ChatItem[]`
 * while strictly preserving `url`, `createdAt`, `platform`, `title`, and `snippet`.
 */
export function applyClassificationToItems(
  items: readonly ChatItem[],
  result: BatchClassificationResult
): ChatItem[] {
  const byChatId = new Map(result.assignments.map((a) => [a.chatId, a]));

  return items.map((item) => {
    const assignment = byChatId.get(item.id);
    if (!assignment) {
      return { ...item, tags: [...item.tags] };
    }
    if (item.locked) {
      return {
        ...item,
        tags: [...item.tags],
        summary: item.summary ?? assignment.summary,
      };
    }
    return {
      ...item,
      projectId: assignment.projectId,
      tags: Array.from(new Set([...item.tags, ...assignment.tags])),
      summary: assignment.summary,
    };
  });
}
