import { getJson } from '../api/client';
import type { AgentSpec, Health, ToolInfo } from '../api/types';

export interface StatusSnapshot {
  live: 'ok' | 'unreachable';
  ready: Health | null;
  tools: ToolInfo[] | null;
  agents: AgentSpec[] | null;
}

/**
 * Reads the four public routes that the Overview shows. None needs a permission header.
 * A failed call leaves its field null, so one missing route does not hide the others.
 */
export async function loadStatus(): Promise<StatusSnapshot> {
  const [live, ready, tools, agents] = await Promise.allSettled([
    getJson<{ status: string }>('/health/live'),
    getJson<Health>('/health/ready'),
    getJson<ToolInfo[]>('/v1/tools'),
    getJson<AgentSpec[]>('/v1/agent-specs'),
  ]);
  return {
    live: live.status === 'fulfilled' && live.value.status === 'ok' ? 'ok' : 'unreachable',
    ready: ready.status === 'fulfilled' ? ready.value : null,
    tools: tools.status === 'fulfilled' ? tools.value : null,
    agents: agents.status === 'fulfilled' ? agents.value : null,
  };
}
