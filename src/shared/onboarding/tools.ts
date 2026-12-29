import { listAgents } from "@dynamicagents/gates-core/agents";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { shownName } from "../identity.js";
import { withChannels } from "../registry.js";

/**
 * Every enabled agent, built-in and custom, surfaced to any caller. Agent names
 * are routing info, not secrets: a mention of an agent someone can't reach still
 * only routes in a channel the admin already allowed, so showing the directory
 * is what lets the concierge route members to the right place.
 */
export async function directoryRead() {
  const enabled = (await listAgents()).filter((a) => a.enabled);
  return {
    agents: (await withChannels(enabled)).map((a) => ({
      name: a.name,
      kind: a.kind,
      displayName: shownName(a),
      channels: a.channels
    }))
  };
}

/**
 * The onboarding concierge's one tool of its own. It reads and never writes, and it is
 * the same for everyone: nothing in it depends on who is asking.
 */
export const onboardingTools: ToolSet = {
  directory_read: tool({
    description:
      "List the enabled agents people can reach, and the channels they are in.",
    inputSchema: z.object({}),
    execute: directoryRead
  })
};
