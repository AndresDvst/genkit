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

import { describe, expect, it } from 'vitest';
import {
  ATIF_SCHEMA_VERSION,
  AtifAudioSourceSchema,
  AtifSubagentTrajectoryRefSchema,
  AtifTrajectorySchema,
  normalizeAtifAudioMediaType,
  type AtifTrajectory,
} from '../../src/types/atif.js';

function makeValidTrajectory(
  overrides: Partial<AtifTrajectory> = {}
): AtifTrajectory {
  return {
    schema_version: ATIF_SCHEMA_VERSION,
    agent: { name: 'test-agent', version: '1.0.0' },
    steps: [{ step_id: 1, source: 'user', message: 'Hello' }],
    ...overrides,
  };
}

describe('ATIF v1.8 schemas', () => {
  it('normalizes non-registered audio MIME aliases to canonical ATIF types', () => {
    expect(normalizeAtifAudioMediaType('audio/mp3')).toBe('audio/mpeg');
    expect(normalizeAtifAudioMediaType('AUDIO/X-WAV')).toBe('audio/wav');
    expect(
      AtifAudioSourceSchema.parse({
        media_type: 'audio/m4a',
        path: 'audio/clip.m4a',
      })
    ).toEqual({
      media_type: 'audio/mp4',
      path: 'audio/clip.m4a',
    });
  });

  it('rejects agent-only fields on non-agent steps', () => {
    const result = AtifTrajectorySchema.safeParse(
      makeValidTrajectory({
        steps: [
          {
            step_id: 1,
            source: 'user',
            message: 'Hello',
            reasoning_content: 'not allowed on user step',
          },
        ],
      })
    );
    expect(result.success).toBe(false);
  });

  it('rejects LLM-only fields when llm_call_count is 0', () => {
    const result = AtifTrajectorySchema.safeParse(
      makeValidTrajectory({
        steps: [
          {
            step_id: 1,
            source: 'agent',
            message: 'Deterministic step',
            llm_call_count: 0,
            metrics: { prompt_tokens: 10 },
          },
        ],
      })
    );
    expect(result.success).toBe(false);
  });

  it('rejects non-sequential step_ids', () => {
    const result = AtifTrajectorySchema.safeParse(
      makeValidTrajectory({
        steps: [
          { step_id: 1, source: 'user', message: 'Hi' },
          { step_id: 3, source: 'agent', message: 'Hello' },
        ],
      })
    );
    expect(result.success).toBe(false);
  });

  it('rejects observation source_call_id that does not match a tool call in the same step', () => {
    const result = AtifTrajectorySchema.safeParse(
      makeValidTrajectory({
        steps: [
          {
            step_id: 1,
            source: 'agent',
            message: '',
            tool_calls: [
              {
                tool_call_id: 'call-1',
                function_name: 'getWeather',
                arguments: {},
              },
            ],
            observation: {
              results: [{ source_call_id: 'call-missing', content: 'Sunny' }],
            },
          },
        ],
      })
    );
    expect(result.success).toBe(false);
  });

  it('rejects unresolvable subagent trajectory refs without trajectory_id or trajectory_path', () => {
    const result = AtifSubagentTrajectoryRefSchema.safeParse({
      session_id: 'run-1',
    });
    expect(result.success).toBe(false);
  });

  it('rejects embedded subagent trajectories missing trajectory_id', () => {
    const result = AtifTrajectorySchema.safeParse(
      makeValidTrajectory({
        subagent_trajectories: [makeValidTrajectory()],
      })
    );
    expect(result.success).toBe(false);
  });

  it('rejects embedded subagent trajectories with duplicate trajectory_id', () => {
    const result = AtifTrajectorySchema.safeParse(
      makeValidTrajectory({
        subagent_trajectories: [
          makeValidTrajectory({ trajectory_id: 'sub-1' }),
          makeValidTrajectory({ trajectory_id: 'sub-1' }),
        ],
      })
    );
    expect(result.success).toBe(false);
  });

  it('accepts a complete multimodal trajectory with embedded subagent', () => {
    const valid = makeValidTrajectory({
      session_id: 'sess-1',
      trajectory_id: 'root-1',
      steps: [
        {
          step_id: 1,
          timestamp: '2026-01-15T12:00:00.000Z',
          source: 'user',
          message: [
            { type: 'text', text: 'Describe this' },
            {
              type: 'image',
              source: { media_type: 'image/png', path: 'images/abc.png' },
            },
          ],
        },
        {
          step_id: 2,
          source: 'agent',
          message: 'Delegating.',
          tool_calls: [
            {
              tool_call_id: 'call-1',
              function_name: 'delegate_to_researcher',
              arguments: { query: 'info' },
            },
          ],
          observation: {
            results: [
              {
                source_call_id: 'call-1',
                content: 'Done',
                subagent_trajectory_ref: [{ trajectory_id: 'sub-1' }],
              },
            ],
          },
        },
      ],
      subagent_trajectories: [makeValidTrajectory({ trajectory_id: 'sub-1' })],
    });
    expect(AtifTrajectorySchema.parse(valid)).toEqual(valid);
  });
});
