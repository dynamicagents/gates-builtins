import type { SlackEnv } from "@dynamicagents/gates-adapters/slack";
import { tool, type ToolSet } from "ai";
import { z } from "zod";

/**
 * Start the Slack adapter's reconcile run. Open to anyone who can DM the concierge:
 * the run is idempotent, and the cron starts the same one regardless.
 */
export async function triggerReconcile(
  env: Pick<SlackEnv, "RECONCILE_WORKFLOW">
): Promise<{ triggered: true; instanceId: string }> {
  const instance = await env.RECONCILE_WORKFLOW.create({});
  return { triggered: true, instanceId: instance.id };
}

/** The tool only a Slack gate's onboarding has. */
export function buildReconcileTools(
  env: Pick<SlackEnv, "RECONCILE_WORKFLOW">
): ToolSet {
  return {
    trigger_reconcile: tool({
      description:
        "Trigger an asynchronous reconcile workflow run, which refreshes the names of the workspace's people and channels.",
      inputSchema: z.object({}),
      execute: () => triggerReconcile(env)
    })
  };
}
