import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../core/models.ts';
import { truncateSnippet } from '../importers/utils.ts';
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

/**
 * Gemini-native Structured Output schema (forces valid JSON matching BatchClassificationResult).
 */
const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['projects', 'assignments'],
  properties: {
    projects: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['id', 'name', 'description', 'color'],
        properties: {
          id: { type: 'STRING' },
          name: { type: 'STRING' },
          description: { type: 'STRING' },
          color: { type: 'STRING' },
        },
      },
    },
    assignments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['chatId', 'projectId', 'tags', 'summary'],
        properties: {
          chatId: { type: 'STRING' },
          projectId: { type: 'STRING' },
          tags: { type: 'ARRAY', items: { type: 'STRING' } },
          summary: { type: 'STRING' },
        },
      },
    },
  },
};

const FALLBACK_COLORS = [
  '#2563EB',
  '#059669',
  '#7C3AED',
  '#D97706',
  '#DB2777',
  '#0891B2',
  '#65A30D',
  '#EA580C',
] as const;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1] ? match[1].trim() : trimmed;
}

function toSlug(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const slug = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug.length >= 2 ? slug : fallback;
}

/**
 * Normalizes minor LLM formatting quirks (e.g. uppercase tags, missing hex #, newlines in summaries)
 * before running our strict `parseAndValidateClassificationResult` check.
 */
export function sanitizeLlmJson(rawJson: string, chunk: readonly ChatItem[]): unknown {
  const parsed = JSON.parse(stripCodeFences(rawJson)) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') return parsed;

  const rawProjects = Array.isArray(parsed.projects) ? parsed.projects : [];
  const projects: ProjectCluster[] = [];
  const projectIdMap = new Map<string, string>();

  rawProjects.slice(0, 12).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const origId = typeof rec.id === 'string' ? rec.id : `project-${idx + 1}`;
    const cleanId = toSlug(origId, `project-${idx + 1}`);
    projectIdMap.set(origId, cleanId);
    projectIdMap.set(cleanId, cleanId);

    const name =
      typeof rec.name === 'string' && rec.name.trim().length >= 2
        ? rec.name.trim().slice(0, 60)
        : `Project ${idx + 1}`;
    const description =
      typeof rec.description === 'string' && rec.description.trim().length >= 4
        ? rec.description.replace(/[\r\n]+/g, ' ').trim().slice(0, 160)
        : `Conversations related to ${name}.`;
    const color =
      typeof rec.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rec.color.trim())
        ? rec.color.trim()
        : FALLBACK_COLORS[idx % FALLBACK_COLORS.length]!;

    if (!projects.some((p) => p.id === cleanId)) {
      projects.push({ id: cleanId, name, description, color });
    }
  });

  if (projects.length === 0) {
    projects.push({
      id: 'general-research',
      name: 'General Research',
      description: 'General conversations.',
      color: '#64748B',
    });
  }

  const fallbackProjectId = projects[0]!.id;
  const validProjectIds = new Set(projects.map((p) => p.id));
  const chunkById = new Map(chunk.map((c) => [c.id, c]));

  const rawAssignments = Array.isArray(parsed.assignments) ? parsed.assignments : [];
  const assignmentByChatId = new Map<
    string,
    { chatId: string; projectId: string; tags: string[]; summary: string }
  >();

  for (const entry of rawAssignments) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const chatId = typeof rec.chatId === 'string' ? rec.chatId.trim() : '';
    if (!chatId || !chunkById.has(chatId) || assignmentByChatId.has(chatId)) continue;

    const rawProjId = typeof rec.projectId === 'string' ? rec.projectId.trim() : '';
    const mappedProjId = projectIdMap.get(rawProjId) ?? toSlug(rawProjId, fallbackProjectId);
    const projectId = validProjectIds.has(mappedProjId) ? mappedProjId : fallbackProjectId;

    const rawTags = Array.isArray(rec.tags) ? rec.tags : [];
    const cleanTags = Array.from(
      new Set(
        rawTags
          .map((t) => toSlug(t, ''))
          .filter((t) => t.length >= 2 && t.length <= 32)
      )
    ).slice(0, 4);
    if (cleanTags.length === 0) {
      cleanTags.push(projectId.slice(0, 32));
    }

    const rawSummary =
      typeof rec.summary === 'string' ? rec.summary.replace(/[\r\n]+/g, ' ').trim() : '';
    let summary = truncateSnippet(
      rawSummary.length >= 4 ? rawSummary : chunkById.get(chatId)?.title ?? 'Conversation summary.',
      160
    );
    if (summary.length < 4) {
      summary = `Short prompt: "${summary}"`;
    }

    assignmentByChatId.set(chatId, { chatId, projectId, tags: cleanTags, summary });
  }

  // Ensure 100% chatId coverage even if the model dropped 1 item in a batch
  for (const item of chunk) {
    if (!assignmentByChatId.has(item.id)) {
      let summary = truncateSnippet(item.title || 'Conversation summary.', 160);
      if (summary.length < 4) summary = `Short prompt: "${summary}"`;
      assignmentByChatId.set(item.id, {
        chatId: item.id,
        projectId: fallbackProjectId,
        tags: [fallbackProjectId.slice(0, 32)],
        summary,
      });
    }
  }

  return {
    projects,
    assignments: Array.from(assignmentByChatId.values()),
  };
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
        responseSchema: GEMINI_RESPONSE_SCHEMA,
        maxOutputTokens: 8192,
        temperature: 0.2,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text;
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
      max_tokens: 4096,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 220)}`);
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
 * Uses strict Structured Outputs (`responseSchema`), smaller 20-chat batches, and 1 automatic
 * retry per batch to prevent malformed/truncated JSON.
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

    const batchSize = Math.max(5, Math.min(25, this.config.batchSize ?? 20));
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

      let validated: BatchClassificationResult | null = null;
      let lastError: unknown = null;

      // Up to 2 attempts per chunk in case of transient malformed/truncated JSON
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const rawJson =
            this.config.provider === 'gemini'
              ? await callGemini(this.config.apiKey, model, built.systemPrompt, built.userPrompt)
              : await callOpenAI(this.config.apiKey, model, built.systemPrompt, built.userPrompt);

          const sanitized = sanitizeLlmJson(rawJson, chunk);
          validated = parseAndValidateClassificationResult(
            sanitized,
            chunk.map((c) => c.id)
          );
          break;
        } catch (err) {
          lastError = err;
        }
      }

      if (!validated) {
        throw lastError instanceof Error
          ? lastError
          : new Error(`Batch ${i + 1} failed to return valid JSON.`);
      }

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
