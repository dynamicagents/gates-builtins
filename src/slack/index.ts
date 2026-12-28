/**
 * `@dynamicagents/gates-builtins/slack`: the two agents a Slack gate comes with, and
 * all a Slack gate imports of this package. The README has the wiring: what to bind,
 * export and configure.
 */
export { slackBuiltins, type SlackBuiltinsConfig } from "./builtins.js";
export type { SlackBuiltinsEnv } from "./env.js";
export type {
  AdminConfig,
  AvatarModel,
  BuiltinConfig,
  BuiltinModel
} from "../shared/config.js";

// The Durable Object classes of the built-ins a Slack gate has, for its entry module
// to export by name. Per agent: the task host that owns its A2A tasks, the identity
// that runs each task's job, and the session each A2A context runs in, which nothing
// binds.
export {
  AdminHost,
  AdminIdentity,
  AdminSession
} from "../shared/admin/agent.js";
export {
  OnboardingHost,
  OnboardingIdentity,
  OnboardingSession
} from "../shared/onboarding/agent.js";
export { AvatarStore } from "../shared/avatar-store.js";
