/**
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { z } from 'zod';

/**
 * Supported ATIF (Agent Trajectory Interchange Format) schema versions.
 */
export const ATIF_SCHEMA_VERSIONS = [
  'ATIF-v1.0',
  'ATIF-v1.1',
  'ATIF-v1.2',
  'ATIF-v1.3',
  'ATIF-v1.4',
  'ATIF-v1.5',
  'ATIF-v1.6',
  'ATIF-v1.7',
  'ATIF-v1.8',
] as const;

/**
 * Current ATIF schema version emitted by Genkit exporters.
 */
export const ATIF_SCHEMA_VERSION = 'ATIF-v1.8' as const;

export const AtifSchemaVersionSchema = z.enum(ATIF_SCHEMA_VERSIONS);
export type AtifSchemaVersion = z.infer<typeof AtifSchemaVersionSchema>;

/**
 * Supported image MIME types in ATIF v1.6+.
 */
export const AtifImageMediaTypeSchema = z.enum([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);
export type AtifImageMediaType = z.infer<typeof AtifImageMediaTypeSchema>;

/**
 * Canonical audio MIME types in ATIF v1.8.
 */
export const AtifAudioMediaTypeSchema = z.enum([
  'audio/wav',
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/flac',
  'audio/webm',
  'audio/aiff',
]);
export type AtifAudioMediaType = z.infer<typeof AtifAudioMediaTypeSchema>;

const ATIF_AUDIO_MEDIA_TYPE_ALIASES: Readonly<
  Record<string, AtifAudioMediaType>
> = {
  'audio/mp3': 'audio/mpeg',
  'audio/mpga': 'audio/mpeg',
  'audio/x-mpeg': 'audio/mpeg',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-aac': 'audio/aac',
  'audio/x-flac': 'audio/flac',
  'audio/x-aiff': 'audio/aiff',
};

/**
 * Normalizes common non-registered audio MIME aliases (e.g. `audio/mp3`)
 * to their canonical ATIF v1.8 MIME type.
 */
export function normalizeAtifAudioMediaType(mediaType: string): string {
  const normalized = mediaType.trim().toLowerCase();
  return ATIF_AUDIO_MEDIA_TYPE_ALIASES[normalized] ?? normalized;
}

/**
 * Zod schema for an ATIF image media source.
 */
export const AtifImageSourceSchema = z
  .object({
    media_type: AtifImageMediaTypeSchema,
    path: z.string(),
  })
  .strict();
export type AtifImageSource = z.infer<typeof AtifImageSourceSchema>;

/**
 * Zod schema for an ATIF audio media source (added in ATIF v1.8).
 */
export const AtifAudioSourceSchema = z
  .object({
    media_type: z.preprocess(
      (val) =>
        typeof val === 'string' ? normalizeAtifAudioMediaType(val) : val,
      AtifAudioMediaTypeSchema
    ),
    path: z.string(),
    duration_sec: z.number().nonnegative().optional(),
  })
  .strict();
export type AtifAudioSource = z.infer<typeof AtifAudioSourceSchema>;

/**
 * Zod schema for a single multimodal content part (text, image, or audio).
 */
export const AtifContentPartSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('text'),
      text: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal('image'),
      source: AtifImageSourceSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('audio'),
      source: AtifAudioSourceSchema,
    })
    .strict(),
]);
export type AtifContentPart = z.infer<typeof AtifContentPartSchema>;

/**
 * Zod schema for a tool call emitted by an agent step.
 */
export const AtifToolCallSchema = z
  .object({
    tool_call_id: z.string(),
    function_name: z.string(),
    arguments: z.record(z.string(), z.unknown()),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type AtifToolCall = z.infer<typeof AtifToolCallSchema>;

/**
 * Zod schema for a reference to a delegated subagent trajectory.
 */
export const AtifSubagentTrajectoryRefSchema = z
  .object({
    trajectory_id: z.string().optional(),
    session_id: z.string().optional(),
    trajectory_path: z.string().optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .refine(
    (ref) =>
      ref.trajectory_id !== undefined || ref.trajectory_path !== undefined,
    {
      message:
        'SubagentTrajectoryRef must set at least one of trajectory_id or trajectory_path',
    }
  );
export type AtifSubagentTrajectoryRef = z.infer<
  typeof AtifSubagentTrajectoryRefSchema
>;

/**
 * Zod schema for a single result within an ATIF observation.
 */
export const AtifObservationResultSchema = z
  .object({
    source_call_id: z.string().optional(),
    content: z.union([z.string(), z.array(AtifContentPartSchema)]).optional(),
    subagent_trajectory_ref: z
      .array(AtifSubagentTrajectoryRefSchema)
      .optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type AtifObservationResult = z.infer<typeof AtifObservationResultSchema>;

/**
 * Zod schema for environment feedback/results attached to a step.
 */
export const AtifObservationSchema = z
  .object({
    results: z.array(AtifObservationResultSchema),
  })
  .strict();
export type AtifObservation = z.infer<typeof AtifObservationSchema>;

/**
 * Zod schema for per-step LLM operational metrics.
 */
export const AtifMetricsSchema = z
  .object({
    prompt_tokens: z.number().int().optional(),
    completion_tokens: z.number().int().optional(),
    cached_tokens: z.number().int().optional(),
    cost_usd: z.number().optional(),
    prompt_token_ids: z.array(z.number().int()).optional(),
    completion_token_ids: z.array(z.number().int()).optional(),
    logprobs: z.array(z.number()).optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type AtifMetrics = z.infer<typeof AtifMetricsSchema>;

const AGENT_ONLY_STEP_FIELDS = [
  'model_name',
  'reasoning_effort',
  'reasoning_content',
  'tool_calls',
  'metrics',
] as const;

const LLM_ONLY_STEP_FIELDS = ['metrics', 'reasoning_content'] as const;

/**
 * Zod schema for a single chronological step in an ATIF trajectory.
 */
export const AtifStepSchema = z
  .object({
    step_id: z.number().int().min(1),
    timestamp: z.string().datetime({ offset: true, local: true }).optional(),
    source: z.enum(['system', 'user', 'agent']),
    model_name: z.string().optional(),
    reasoning_effort: z.union([z.string(), z.number()]).optional(),
    message: z.union([z.string(), z.array(AtifContentPartSchema)]),
    reasoning_content: z.string().optional(),
    tool_calls: z.array(AtifToolCallSchema).optional(),
    observation: AtifObservationSchema.optional(),
    metrics: AtifMetricsSchema.optional(),
    is_copied_context: z.boolean().optional(),
    llm_call_count: z.number().int().min(0).optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .superRefine((step, ctx) => {
    if (step.source !== 'agent') {
      for (const field of AGENT_ONLY_STEP_FIELDS) {
        if (step[field] !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `Field '${field}' is only applicable when source is 'agent', but source is '${step.source}'`,
          });
        }
      }
    }
    if (step.source === 'agent' && step.llm_call_count === 0) {
      for (const field of LLM_ONLY_STEP_FIELDS) {
        if (step[field] !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `Field '${field}' must be absent when llm_call_count is 0`,
          });
        }
      }
    }
  });
export type AtifStep = z.infer<typeof AtifStepSchema>;

/**
 * Zod schema for ATIF agent configuration.
 */
export const AtifAgentSchema = z
  .object({
    name: z.string(),
    version: z.string(),
    model_name: z.string().optional(),
    tool_definitions: z.array(z.record(z.string(), z.unknown())).optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type AtifAgent = z.infer<typeof AtifAgentSchema>;

/**
 * Zod schema for aggregate trajectory metrics.
 */
export const AtifFinalMetricsSchema = z
  .object({
    total_prompt_tokens: z.number().int().optional(),
    total_completion_tokens: z.number().int().optional(),
    total_cached_tokens: z.number().int().optional(),
    total_cost_usd: z.number().optional(),
    total_steps: z.number().int().min(0).optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type AtifFinalMetrics = z.infer<typeof AtifFinalMetricsSchema>;

/**
 * Complete ATIF (Agent Trajectory Interchange Format) v1.8 trajectory document.
 */
export interface AtifTrajectory {
  schema_version: AtifSchemaVersion;
  session_id?: string;
  trajectory_id?: string;
  agent: AtifAgent;
  steps: AtifStep[];
  notes?: string;
  final_metrics?: AtifFinalMetrics;
  continued_trajectory_ref?: string;
  extra?: Record<string, unknown>;
  subagent_trajectories?: AtifTrajectory[];
}

/**
 * Zod schema for an ATIF v1.8 trajectory document, enforcing sequential
 * `step_id`s, unique embedded subagent `trajectory_id`s, and matching
 * `observation.results[].source_call_id` references.
 */
export const AtifTrajectorySchema: z.ZodType<
  AtifTrajectory,
  z.ZodTypeDef,
  unknown
> = z.lazy(() =>
  z
    .object({
      schema_version: AtifSchemaVersionSchema,
      session_id: z.string().optional(),
      trajectory_id: z.string().optional(),
      agent: AtifAgentSchema,
      steps: z.array(AtifStepSchema).min(1),
      notes: z.string().optional(),
      final_metrics: AtifFinalMetricsSchema.optional(),
      continued_trajectory_ref: z.string().optional(),
      extra: z.record(z.string(), z.unknown()).optional(),
      subagent_trajectories: z.array(AtifTrajectorySchema).optional(),
    })
    .strict()
    .superRefine((trajectory, ctx) => {
      for (let i = 0; i < trajectory.steps.length; i++) {
        const expectedStepId = i + 1;
        if (trajectory.steps[i].step_id !== expectedStepId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['steps', i, 'step_id'],
            message: `Expected sequential step_id ${expectedStepId}, got ${trajectory.steps[i].step_id}`,
          });
        }
      }

      if (trajectory.subagent_trajectories) {
        const seenIds = new Set<string>();
        for (let i = 0; i < trajectory.subagent_trajectories.length; i++) {
          const sub = trajectory.subagent_trajectories[i];
          if (!sub.trajectory_id) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['subagent_trajectories', i, 'trajectory_id'],
              message:
                'Embedded subagent trajectories must set a non-empty trajectory_id',
            });
          } else if (seenIds.has(sub.trajectory_id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['subagent_trajectories', i, 'trajectory_id'],
              message: `Duplicate embedded subagent trajectory_id '${sub.trajectory_id}'`,
            });
          } else {
            seenIds.add(sub.trajectory_id);
          }
        }
      }

      for (let i = 0; i < trajectory.steps.length; i++) {
        const step = trajectory.steps[i];
        if (!step.observation) continue;
        const toolCallIds = new Set(
          (step.tool_calls ?? []).map((tc) => tc.tool_call_id)
        );
        for (let j = 0; j < step.observation.results.length; j++) {
          const result = step.observation.results[j];
          if (
            result.source_call_id !== undefined &&
            !toolCallIds.has(result.source_call_id)
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['steps', i, 'observation', 'results', j, 'source_call_id'],
              message: `Observation source_call_id '${result.source_call_id}' not found in step ${step.step_id}'s tool_calls`,
            });
          }
        }
      }
    })
);
