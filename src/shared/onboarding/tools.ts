import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  listAgents,
  listChannelsForAgents,
  type AgentRow
} from "@dynamicagents/gates-core/agents";
import type { OnboardingAdapter } from "../adapter.js";
import type { BuiltinsEnv } from "../env.js";
import { shownName } from "../identity.js";

/**
 * The tool every onboarding concierge has: one **read-only** `directory_read`, whose
 * operations are:
 *   - `agents`: the agents a caller can reach, and the channels they live in
 *   - `health`: on-demand registry status
 *
 * The same for everyone: nothing here depends on who is asking, there is no deny, and
 * nothing is written. An adapter may add tools of its own (`../adapter.ts`).
 *
 * Logic is split from the AI-SDK wiring so it unit-tests without an LLM.
 */

type ToolResult = Record<string, unknown>;

function shapeAgent(a: AgentRow, channels: string[]): ToolResult {
  return {
    name: a.name,
    kind: a.kind,
    displayName: shownName(a),
    channels
  };
}

// ---------------------------------------------------------------------------
// Pure handlers (exported for tests).
// ---------------------------------------------------------------------------

/**
 * Every enabled agent, built-in and custom, surfaced to any caller. Agent names
 * and the channels they live in are routing info, not secrets: a name mention
 * only routes in a channel the admin already allowed, so showing the directory
 * is what lets the concierge route members to the right place.
 */
export async function directoryAgents(): Promise<ToolResult> {
  const enabled = (await listAgents()).filter((a) => a.enabled);
  const channelsByAgent = await listChannelsForAgents(
    enabled.map((a) => a.name)
  );
  const byAgent = new Map<string, string[]>();
  for (const { agentName, channelId } of channelsByAgent) {
    const entry = byAgent.get(agentName);
    if (entry) entry.push(channelId);
    else byAgent.set(agentName, [channelId]);
  }
  return {
    agents: enabled.map((a) => shapeAgent(a, byAgent.get(a.name) ?? []))
  };
}

/** On-demand status, computed live from the registry. */
export async function directoryHealth(): Promise<ToolResult> {
  const enabled = (await listAgents()).filter((a) => a.enabled);
  return { enabledAgentCount: enabled.length };
}

// ---------------------------------------------------------------------------
// AI-SDK tool wiring: a thin wrapper over the handlers above.
// ---------------------------------------------------------------------------

export type DirectoryReadArgs = {
  operation: "agents" | "health";
};

async function directoryRead(args: DirectoryReadArgs): Promise<ToolResult> {
  switch (args.operation) {
    case "agents":
      return directoryAgents();
    case "health":
      return directoryHealth();
  }
}

/** The onboarding concierge's tool set: the directory, and what its adapter adds. */
export function buildOnboardingTools<Env extends BuiltinsEnv>(
  { tools }: Pick<OnboardingAdapter<Env>, "tools">,
  env: Env
): ToolSet {
  return {
    directory_read: tool({
      description:
        "Read-only directory lookups for routing and status. " +
        "operation=agents lists agents you can reach (and the channels they're in); " +
        "operation=health reports basic system status.",
      inputSchema: z.object({
        operation: z.enum(["agents", "health"])
      }),
      execute: (args) => directoryRead(args)
    }),
    ...tools?.build(env)
  };
}
