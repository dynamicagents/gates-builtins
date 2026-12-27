/**
 * `@dynamicagents/gates-builtins/slack`: the two agents a Slack gate comes with.
 * The README has the wiring: what to bind, export and configure.
 */
export { slackBuiltins } from "./builtins.js";
export type {
  BuiltinConfig,
  BuiltinModel,
  SlackBuiltinsConfig
} from "./config.js";
export type { SlackBuiltinsEnv } from "./env.js";

// The Durable Object classes, for the gate's entry module to export by name. Per
// agent: the task host that owns its A2A tasks, the identity that runs each task's
// job, and the session each A2A context runs in, which nothing binds.
export { AdminHost } from "./admin/host.js";
export { AdminIdentity, AdminSession } from "./admin/agent.js";
export { OnboardingHost } from "./onboarding/host.js";
export { OnboardingIdentity, OnboardingSession } from "./onboarding/agent.js";
export { AvatarStore } from "./avatar-store.js";
