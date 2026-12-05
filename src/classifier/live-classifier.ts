import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../core/models.ts';
import { buildClassificationPrompt } from './prompt.ts';
import { parseAndValidateClassificationResult } from './schema.ts';
import type { BatchClassifier, ClassificationPromptOptions } from './types.ts';

export type LlmProvider = 'gemini' | 'openai';

export interface LiveLlmConfig {
  provider: LlmProvider;
  apiKey: string;
  model?: string;
  batchSize?: number;
  onProgress?: (completedBatches: number, totalBatches: number) => void;
}

export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1] ? match[1].trim() : trimmed;
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API returned an empty response.');
  }
  return stripCodeFences(text);
}

async function callOpenAI(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenAI API returned an empty response.');
  }
  return stripCodeFences(text);
}

/**
 * Browser-direct BYOK BatchClassifier for multilingual (e.g. Greek + English) smart clustering.
 * Sends ONLY minimal metadata (`id`, `platform`, `title`, 280-char `snippet`) directly to the
 * user's chosen LLM provider — zero external ChatShelf backend.
 */
export class LiveLlmBatchClassifier implements BatchClassifier {
  readonly name: string;
  private readonly config: LiveLlmConfig;

  constructor(config: LiveLlmConfig) {
    this.config = config;
    this.name = `live-${config.provider}`;
  }

  async classifyBatch(
    items: readonly ChatItem[],
    options?: ClassificationPromptOptions
  ): Promise<BatchClassificationResult> {
    if (items.length === 0) {
      throw new Error('Cannot classify an empty batch of ChatItems.');
    }

    const batchSize = Math.max(5, Math.min(60, this.config.batchSize ?? 40));
    const model = this.config.model?.trim() || DEFAULT_MODELS[this.config.provider];
    const totalBatches = Math.ceil(items.length / batchSize);

    const accumulatedProjects = new Map<string, ProjectCluster>();
    const accumulatedAssignments: BatchClassificationResult['assignments'] = [];

    if (options?.existingProjects) {
      for (const proj of options.existingProjects) {
        accumulatedProjects.set(proj.id, { ...proj });
      }
    }

    for (let i = 0; i < totalBatches; i++) {
      const chunk = items.slice(i * batchSize, (i + 1) * batchSize);
      const built = buildClassificationPrompt(chunk, {
        ...options,
        existingProjects: Array.from(accumulatedProjects.values()).map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
        })),
      });

      const rawJson =
        this.config.provider === 'gemini'
          ? await callGemini(this.config.apiKey, model, built.systemPrompt, built.userPrompt)
          : await callOpenAI(this.config.apiKey, model, built.systemPrompt, built.userPrompt);

      const validated = parseAndValidateClassificationResult(
        rawJson,
        chunk.map((c) => c.id)
      );

      for (const proj of validated.projects) {
        if (!accumulatedProjects.has(proj.id)) {
          accumulatedProjects.set(proj.id, proj);
        }
      }
      accumulatedAssignments.push(...validated.assignments);
      this.config.onProgress?.(i + 1, totalBatches);
    }

    return {
      projects: Array.from(accumulatedProjects.values()),
      assignments: accumulatedAssignments,
    };
  }
}
