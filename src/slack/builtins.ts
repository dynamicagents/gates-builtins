import type { GateBuiltins } from "@dynamicagents/gates-core";
import { createBuiltins } from "../shared/builtins.js";
import type { BuiltinConfig, BuiltinsConfig } from "../shared/config.js";
import { slackBuiltinsAdapter } from "./adapter.js";
import type { SlackBuiltinsEnv } from "./env.js";

/** What `slackBuiltins` takes. A Slack gate always has both built-ins. */
export interface SlackBuiltinsConfig extends Omit<BuiltinsConfig, "adapter"> {
  onboarding: BuiltinConfig;
}

/**
 * The two agents a Slack gate comes with, for `createGate`'s `builtins`: Agents
 * Admin, in the admin channel, and onboarding, in every direct message. They are the
 * shared ones, with what {@link slackBuiltinsAdapter} says about Slack.
 *
 * Call it once, at the top level of the Worker's entry module, and export this
 * module's Durable Object classes from there too. Every Durable Object loads that
 * module, and the built-ins read what they are configured with from inside theirs.
 */
export function slackBuiltins<Env extends SlackBuiltinsEnv = SlackBuiltinsEnv>(
  config: SlackBuiltinsConfig
): GateBuiltins<Env> {
  return createBuiltins<Env>({ ...config, adapter: slackBuiltinsAdapter });
}
