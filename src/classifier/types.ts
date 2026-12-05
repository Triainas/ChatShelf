import type { BatchClassificationResult, ChatItem, Platform } from '../core/models.ts';

/**
 * Minimal privacy-preserving projection sent to a BatchClassifier.
 * Full chat histories, URLs, and raw transcripts are intentionally excluded.
 */
export interface ClassificationInputItem {
  id: string;
  platform: Platform;
  title: string;
  snippet: string;
}

export interface ClassificationPromptOptions {
  /** Target minimum number of project clusters (default: 8). */
  minProjects?: number;
  /** Target maximum number of project clusters (default: 12). */
  maxProjects?: number;
  /** Max snippet characters included per item (default: 280). */
  maxSnippetLength?: number;
  /** Existing project names/IDs to encourage stable clustering across batches. */
  existingProjects?: Array<{ id: string; name: string; description: string }>;
}

export interface BuiltClassificationPrompt {
  systemPrompt: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
  inputItems: ClassificationInputItem[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Pluggable classifier contract so local mocks and future live LLM providers
 * are completely interchangeable.
 */
export interface BatchClassifier {
  readonly name: string;
  classifyBatch(
    items: readonly ChatItem[],
    options?: ClassificationPromptOptions
  ): Promise<BatchClassificationResult>;
}
