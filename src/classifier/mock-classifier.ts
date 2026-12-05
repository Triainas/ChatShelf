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
  /** Whole-word keywords/phrases (ASCII or Unicode). */
  keywords: Array<{ term: string; tag?: string }>;
}

const DEFAULT_BUCKETS: readonly HeuristicBucket[] = [
  {
    id: 'frontend-ui',
    name: 'Frontend & UI',
    description: 'Web interfaces, CSS layouts, Chrome extensions, and component architecture.',
    color: '#2563EB',
    keywords: [
      { term: 'react' },
      { term: 'css' },
      { term: 'html' },
      { term: 'ui' },
      { term: 'ux' },
      { term: 'chrome' },
      { term: 'extension' },
      { term: 'manifest' },
      { term: 'tailwind' },
      { term: 'dom' },
      { term: 'ctrl+k', tag: 'ctrl-k' },
      { term: 'frontend' },
      { term: 'dashboard' },
      { term: 'javascript' },
      { term: 'typescript' },
      { term: 'vite' },
      { term: 'nextjs', tag: 'nextjs' },
    ],
  },
  {
    id: 'backend-data',
    name: 'Backend & Data',
    description: 'APIs, databases, SQL tuning, schemas, and server-side architecture.',
    color: '#059669',
    keywords: [
      { term: 'sql' },
      { term: 'postgres' },
      { term: 'postgresql', tag: 'postgres' },
      { term: 'database' },
      { term: 'api' },
      { term: 'indexeddb' },
      { term: 'sqlite' },
      { term: 'schema' },
      { term: 'query' },
      { term: 'backend' },
      { term: 'cache' },
      { term: 'redis' },
      { term: 'python' },
      { term: 'node' },
      { term: 'server' },
    ],
  },
  {
    id: 'ai-llm-tooling',
    name: 'AI & LLM Tooling',
    description: 'Prompt engineering, structured outputs, embeddings, and AI workflows.',
    color: '#7C3AED',
    keywords: [
      { term: 'llm' },
      { term: 'prompt' },
      { term: 'prompts', tag: 'prompt' },
      { term: 'embedding' },
      { term: 'embeddings', tag: 'embedding' },
      { term: 'agent' },
      { term: 'agents', tag: 'agent' },
      { term: 'rag' },
      { term: 'fine-tuning', tag: 'fine-tuning' },
      { term: 'openai' },
      { term: 'anthropic' },
      { term: 'ollama' },
      { term: 'mcp' },
      { term: 'structured output', tag: 'structured-output' },
      { term: 'json schema', tag: 'json-schema' },
      { term: 'token' },
      { term: 'tokens', tag: 'token' },
    ],
  },
  {
    id: 'devops-infra',
    name: 'DevOps & Infrastructure',
    description: 'CI/CD pipelines, Docker, Linux, Git workflows, and cloud deployments.',
    color: '#D97706',
    keywords: [
      { term: 'docker' },
      { term: 'git' },
      { term: 'github' },
      { term: 'ci' },
      { term: 'deploy' },
      { term: 'deployment', tag: 'deploy' },
      { term: 'linux' },
      { term: 'bash' },
      { term: 'kubernetes' },
      { term: 'terraform' },
      { term: 'aws' },
      { term: 'vercel' },
      { term: 'nginx' },
      { term: 'codespaces' },
    ],
  },
  {
    id: 'business-marketing',
    name: 'Business & Branding',
    description: 'Brand naming, logos, launches, marketing strategy, and startup ideas.',
    color: '#DB2777',
    keywords: [
      { term: 'brand' },
      { term: 'branding', tag: 'brand' },
      { term: 'logo' },
      { term: 'launch' },
      { term: 'marketing' },
      { term: 'startup' },
      { term: 'company' },
      { term: 'beverage' },
      { term: 'product' },
      { term: 'customer' },
      { term: 'customers', tag: 'customer' },
      { term: 'reddit' },
      { term: 'pitch' },
      { term: 'names', tag: 'naming' },
      { term: 'roadmap' },
      { term: 'prd' },
      { term: 'μάρκετινγκ', tag: 'marketing' },
      { term: 'επιχείρηση', tag: 'business' },
      { term: 'λογότυπο', tag: 'logo' },
    ],
  },
  {
    id: 'finance-investing',
    name: 'Finance & Investing',
    description: 'Markets, investments, budgets, pricing, taxes, and financial modeling.',
    color: '#65A30D',
    keywords: [
      { term: 'investment' },
      { term: 'investments', tag: 'investment' },
      { term: 'investing', tag: 'investment' },
      { term: 'market' },
      { term: 'markets', tag: 'market' },
      { term: 'stocks', tag: 'stocks' },
      { term: 'etf' },
      { term: 'portfolio' },
      { term: 'budget' },
      { term: 'tax' },
      { term: 'taxes', tag: 'tax' },
      { term: 'pricing' },
      { term: 'invoice' },
      { term: 'finance' },
      { term: 'spreadsheet' },
      { term: 'runway' },
      { term: 'crypto' },
      { term: 'επένδυση', tag: 'investment' },
      { term: 'επενδύσεις', tag: 'investment' },
      { term: 'χρηματιστήριο', tag: 'stocks' },
    ],
  },
  {
    id: 'content-video',
    name: 'Content, Writing & Video',
    description: 'Video scripts, copywriting, blog posts, emails, and creative storytelling.',
    color: '#E11D48',
    keywords: [
      { term: 'video' },
      { term: 'script' },
      { term: 'shot-by-shot', tag: 'video-script' },
      { term: 'youtube' },
      { term: 'blog' },
      { term: 'article' },
      { term: 'email' },
      { term: 'draft' },
      { term: 'copywriting' },
      { term: 'story' },
      { term: 'translate' },
      { term: 'translation', tag: 'translation' },
      { term: 'βίντεο', tag: 'video' },
      { term: 'σενάριο', tag: 'script' },
      { term: 'κείμενο', tag: 'writing' },
      { term: 'άρθρο', tag: 'article' },
    ],
  },
  {
    id: 'career-learning',
    name: 'Career & Learning',
    description: 'Courses, interview prep, study plans, algorithms, and skill development.',
    color: '#0891B2',
    keywords: [
      { term: 'interview' },
      { term: 'resume' },
      { term: 'cv' },
      { term: 'algorithm' },
      { term: 'study' },
      { term: 'learn' },
      { term: 'learning', tag: 'learning' },
      { term: 'book' },
      { term: 'course' },
      { term: 'coursera' },
      { term: 'career' },
      { term: 'system design', tag: 'system-design' },
      { term: 'quiz' },
      { term: 'μάθημα', tag: 'learning' },
      { term: 'συνέντευξη', tag: 'interview' },
    ],
  },
  {
    id: 'personal-lifestyle',
    name: 'Personal, Travel & Health',
    description: 'Travel itineraries, fitness, recipes, and everyday planning.',
    color: '#EA580C',
    keywords: [
      { term: 'travel' },
      { term: 'trip' },
      { term: 'flight' },
      { term: 'hotel' },
      { term: 'itinerary' },
      { term: 'recipe' },
      { term: 'cook' },
      { term: 'cooking', tag: 'cooking' },
      { term: 'workout' },
      { term: 'fitness' },
      { term: 'kettlebell' },
      { term: 'gym' },
      { term: 'health' },
      { term: 'ταξίδι', tag: 'travel' },
      { term: 'συνταγή', tag: 'recipe' },
      { term: 'προπόνηση', tag: 'fitness' },
    ],
  },
  {
    id: 'general-research',
    name: 'General Research',
    description: 'Exploratory questions and miscellaneous cross-topic conversations.',
    color: '#64748B',
    keywords: [],
  },
];

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Unicode-aware whole-word match so "rag" does NOT match "beverage" and "ui" does NOT match "fluid".
 */
function matchesWholeWord(haystack: string, term: string): boolean {
  const escaped = escapeRegex(term);
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'iu');
  return pattern.test(haystack);
}

function toTagSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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
 * Deterministic, offline-only classifier using whole-word matching and multi-topic
 * secondary tagging so Subject Crossovers work out of the box before connecting a live LLM.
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
      const haystack = `${item.title} ${item.snippet}`;
      const scoredBuckets: Array<{ bucket: HeuristicBucket; tags: string[] }> = [];

      for (const bucket of DEFAULT_BUCKETS) {
        if (bucket.keywords.length === 0) continue;
        const matchedTags: string[] = [];
        for (const kw of bucket.keywords) {
          if (matchesWholeWord(haystack, kw.term)) {
            const slug = toTagSlug(kw.tag ?? kw.term);
            if (slug.length >= 2 && slug.length <= 32 && !matchedTags.includes(slug)) {
              matchedTags.push(slug);
            }
          }
        }
        if (matchedTags.length > 0) {
          scoredBuckets.push({ bucket, tags: matchedTags });
        }
      }

      scoredBuckets.sort((a, b) => b.tags.length - a.tags.length);

      const primary = scoredBuckets[0]?.bucket ?? DEFAULT_BUCKETS[DEFAULT_BUCKETS.length - 1]!;
      const secondary = scoredBuckets[1];

      if (!usedBuckets.has(primary.id)) {
        usedBuckets.set(primary.id, {
          id: primary.id,
          name: primary.name,
          description: primary.description,
          color: primary.color,
        });
      }

      // Include primary matched tags + 1 secondary cross-domain tag when a chat bridges 2 topics
      const combinedTags = new Set<string>();
      for (const t of (scoredBuckets[0]?.tags ?? []).slice(0, 3)) {
        combinedTags.add(t);
      }
      if (secondary && secondary.tags[0] && combinedTags.size < 4) {
        combinedTags.add(secondary.tags[0]);
      }
      if (combinedTags.size === 0) {
        combinedTags.add(primary.id);
      }

      assignments.push({
        chatId: item.id,
        projectId: primary.id,
        tags: Array.from(combinedTags).slice(0, 4),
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
 * while strictly preserving `url`, `createdAt`, `platform`, `title`, `snippet`, and locked edits.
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
