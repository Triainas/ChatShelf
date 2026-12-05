import { DEFAULT_SNIPPET_MAX_LENGTH, type ChatItem } from '../core/models.ts';
import { truncateSnippet } from '../importers/utils.ts';
import { BATCH_CLASSIFICATION_JSON_SCHEMA } from './schema.ts';
import type {
  BuiltClassificationPrompt,
  ClassificationInputItem,
  ClassificationPromptOptions,
} from './types.ts';

/**
 * Projects `ChatItem[]` into the minimal metadata-only payload allowed for classification.
 * Never includes full transcripts, URLs, or extraneous fields.
 */
export function toClassificationInput(
  items: readonly ChatItem[],
  maxSnippetLength: number = DEFAULT_SNIPPET_MAX_LENGTH
): ClassificationInputItem[] {
  return items.map((item) => ({
    id: item.id,
    platform: item.platform,
    title: item.title.trim(),
    snippet: truncateSnippet(item.snippet, maxSnippetLength),
  }));
}

/**
 * Builds the system prompt, user prompt, and strict JSON Schema for batch-clustering
 * conversations into 8-12 smart projects with tags and 1-line summaries.
 */
export function buildClassificationPrompt(
  items: readonly ChatItem[],
  options?: ClassificationPromptOptions
): BuiltClassificationPrompt {
  const minProjects = options?.minProjects ?? 8;
  const maxProjects = options?.maxProjects ?? 12;
  const maxSnippetLength = options?.maxSnippetLength ?? DEFAULT_SNIPPET_MAX_LENGTH;

  const inputItems = toClassificationInput(items, maxSnippetLength);
  const effectiveMin = Math.min(minProjects, Math.max(1, inputItems.length));
  const effectiveMax = Math.min(maxProjects, Math.max(1, inputItems.length));

  const systemPrompt = [
    'You are a precise knowledge organizer for a local-first cross-LLM chat library.',
    `Group the provided conversations into between ${effectiveMin} and ${effectiveMax} smart, cohesive project clusters.`,
    'Rules:',
    '- Return ONLY valid JSON matching the provided JSON Schema (no markdown fences, no commentary).',
    '- Every input chat ID must appear exactly once in `assignments`.',
    '- Every `assignments[].projectId` must match a `projects[].id`.',
    '- Project IDs and tags must be lowercase kebab-case (e.g. "frontend-architecture", "sql-tuning").',
    '- Assign 1-4 focused tags and a crisp single-line summary (<= 160 chars, no newlines) per conversation.',
    '- Reuse existing project IDs when provided and semantically appropriate.',
  ].join('\n');

  const existingSection =
    options?.existingProjects && options.existingProjects.length > 0
      ? `\nExisting projects to reuse when relevant:\n${JSON.stringify(options.existingProjects, null, 2)}\n`
      : '';

  const userPrompt = [
    `Classify the following ${inputItems.length} conversations into smart projects.`,
    existingSection,
    'Conversations (metadata only: id, platform, title, bounded snippet):',
    JSON.stringify(inputItems, null, 2),
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');

  return {
    systemPrompt,
    userPrompt,
    jsonSchema: BATCH_CLASSIFICATION_JSON_SCHEMA as unknown as Record<string, unknown>,
    inputItems,
  };
}
