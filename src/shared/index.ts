/**
 * `@dynamicagents/gates-builtins/shared`: the built-in agents themselves, for an
 * adapter to give its gates. A gate on an adapter this package has a subpath for
 * imports that one instead, `./slack` say, which is these with its own part filled in.
 */
export { createBuiltins } from "./builtins.js";
export type { BuiltinsAdapter, OnboardingAdapter } from "./adapter.js";
export type { BuiltinConfig, BuiltinModel, BuiltinsConfig } from "./config.js";
export type { BuiltinsEnv } from "./env.js";

// The Durable Object classes, for a gate's entry module to export by name:
// onboarding's only when the adapter has that agent. Nothing binds a session.
export { AdminHost } from "./admin/host.js";
export { AdminIdentity, AdminSession } from "./admin/agent.js";
export { OnboardingHost } from "./onboarding/host.js";
export { OnboardingIdentity, OnboardingSession } from "./onboarding/agent.js";
export { AvatarStore } from "./avatar-store.js";
