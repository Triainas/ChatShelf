import type { BatchClassificationResult } from '../core/models.ts';
import type { ValidationResult } from './types.ts';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/**
 * Strict JSON Schema for `BatchClassificationResult`.
 * Compatible with LLM Structured Outputs (`additionalProperties: false`).
 */
export const BATCH_CLASSIFICATION_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'BatchClassificationResult',
  type: 'object',
  additionalProperties: false,
  required: ['projects', 'assignments'],
  properties: {
    projects: {
      type: 'array',
      minItems: 1,
      maxItems: 12,
      description: 'Smart project clusters (aim for 8-12 for full libraries; fewer for small batches).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'name', 'description', 'color'],
        properties: {
          id: {
            type: 'string',
            pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
            minLength: 2,
            maxLength: 48,
            description: 'Lowercase kebab-case unique project identifier.',
          },
          name: {
            type: 'string',
            minLength: 2,
            maxLength: 60,
            description: 'Short, human-readable project cluster name.',
          },
          description: {
            type: 'string',
            minLength: 4,
            maxLength: 160,
            description: 'One-line description of what conversations belong in this project.',
          },
          color: {
            type: 'string',
            pattern: '^#[0-9a-fA-F]{6}$',
            description: 'Hex accent color for UI badges (e.g. #3B82F6).',
          },
        },
      },
    },
    assignments: {
      type: 'array',
      minItems: 1,
      description: 'One classification assignment per input chat ID.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['chatId', 'projectId', 'tags', 'summary'],
        properties: {
          chatId: {
            type: 'string',
            minLength: 1,
            description: 'Exact ChatItem.id from the input batch.',
          },
          projectId: {
            type: 'string',
            pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
            description: 'Must match one of projects[].id.',
          },
          tags: {
            type: 'array',
            minItems: 1,
            maxItems: 4,
            items: {
              type: 'string',
              pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
              minLength: 2,
              maxLength: 32,
            },
            description: '1-4 concise lowercase kebab-case tags.',
          },
          summary: {
            type: 'string',
            minLength: 4,
            maxLength: 160,
            description: 'Single-line summary (no newlines).',
          },
        },
      },
    },
  },
} as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Runtime validator enforcing both the strict JSON schema and referential integrity
 * (every assignment references a declared project and covers expected chat IDs).
 */
export function validateBatchClassificationResult(
  data: unknown,
  expectedChatIds?: readonly string[]
): ValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(data)) {
    return { valid: false, errors: ['Result must be a JSON object.'] };
  }

  const allowedRootKeys = new Set(['projects', 'assignments']);
  for (const key of Object.keys(data)) {
    if (!allowedRootKeys.has(key)) {
      errors.push(`Unexpected root property: "${key}".`);
    }
  }

  if (!Array.isArray(data.projects) || data.projects.length === 0) {
    errors.push('"projects" must be a non-empty array.');
  } else if (data.projects.length > 12) {
    errors.push(`"projects" must contain at most 12 clusters (received ${data.projects.length}).`);
  }

  const projectIds = new Set<string>();
  if (Array.isArray(data.projects)) {
    data.projects.forEach((proj, idx) => {
      if (!isPlainObject(proj)) {
        errors.push(`projects[${idx}] must be an object.`);
        return;
      }

      const allowedProjKeys = new Set(['id', 'name', 'description', 'color']);
      for (const key of Object.keys(proj)) {
        if (!allowedProjKeys.has(key)) {
          errors.push(`projects[${idx}] has unexpected property "${key}".`);
        }
      }

      if (typeof proj.id !== 'string' || !SLUG_PATTERN.test(proj.id)) {
        errors.push(`projects[${idx}].id must be a lowercase kebab-case slug.`);
      } else if (projectIds.has(proj.id)) {
        errors.push(`Duplicate project id "${proj.id}".`);
      } else {
        projectIds.add(proj.id);
      }

      if (typeof proj.name !== 'string' || proj.name.trim().length < 2 || proj.name.length > 60) {
        errors.push(`projects[${idx}].name must be 2-60 characters.`);
      }

      if (
        typeof proj.description !== 'string' ||
        proj.description.trim().length < 4 ||
        proj.description.length > 160
      ) {
        errors.push(`projects[${idx}].description must be 4-160 characters.`);
      }

      if (proj.color !== undefined) {
        if (typeof proj.color !== 'string' || !HEX_COLOR_PATTERN.test(proj.color)) {
          errors.push(`projects[${idx}].color must be a 6-digit hex color (e.g. #3B82F6).`);
        }
      }
    });
  }

  if (!Array.isArray(data.assignments) || data.assignments.length === 0) {
    errors.push('"assignments" must be a non-empty array.');
  }

  const seenChatIds = new Set<string>();
  if (Array.isArray(data.assignments)) {
    data.assignments.forEach((assignment, idx) => {
      if (!isPlainObject(assignment)) {
        errors.push(`assignments[${idx}] must be an object.`);
        return;
      }

      const allowedAssignmentKeys = new Set(['chatId', 'projectId', 'tags', 'summary']);
      for (const key of Object.keys(assignment)) {
        if (!allowedAssignmentKeys.has(key)) {
          errors.push(`assignments[${idx}] has unexpected property "${key}".`);
        }
      }

      if (typeof assignment.chatId !== 'string' || assignment.chatId.trim().length === 0) {
        errors.push(`assignments[${idx}].chatId must be a non-empty string.`);
      } else if (seenChatIds.has(assignment.chatId)) {
        errors.push(`Duplicate assignment for chatId "${assignment.chatId}".`);
      } else {
        seenChatIds.add(assignment.chatId);
      }

      if (typeof assignment.projectId !== 'string' || !projectIds.has(assignment.projectId)) {
        errors.push(
          `assignments[${idx}].projectId "${String(assignment.projectId)}" does not match any declared project.`
        );
      }

      if (!Array.isArray(assignment.tags) || assignment.tags.length < 1 || assignment.tags.length > 4) {
        errors.push(`assignments[${idx}].tags must contain 1-4 tags.`);
      } else {
        for (const tag of assignment.tags) {
          if (typeof tag !== 'string' || !SLUG_PATTERN.test(tag) || tag.length < 2 || tag.length > 32) {
            errors.push(`assignments[${idx}].tags contains invalid tag "${String(tag)}".`);
          }
        }
      }

      if (
        typeof assignment.summary !== 'string' ||
        assignment.summary.trim().length < 4 ||
        assignment.summary.length > 160 ||
        /[\r\n]/.test(assignment.summary)
      ) {
        errors.push(`assignments[${idx}].summary must be a single line (4-160 chars, no newlines).`);
      }
    });
  }

  if (expectedChatIds && expectedChatIds.length > 0) {
    const expectedSet = new Set(expectedChatIds);
    for (const id of expectedSet) {
      if (!seenChatIds.has(id)) {
        errors.push(`Missing assignment for expected chatId "${id}".`);
      }
    }
    for (const id of seenChatIds) {
      if (!expectedSet.has(id)) {
        errors.push(`Assignment references unknown chatId "${id}".`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Parses and validates raw JSON (string or object) into a typed `BatchClassificationResult`.
 */
export function parseAndValidateClassificationResult(
  raw: unknown,
  expectedChatIds?: readonly string[]
): BatchClassificationResult {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const validation = validateBatchClassificationResult(parsed, expectedChatIds);
  if (!validation.valid) {
    throw new Error(`Invalid BatchClassificationResult:\n- ${validation.errors.join('\n- ')}`);
  }
  return parsed as BatchClassificationResult;
}
