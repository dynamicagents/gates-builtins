import type { CoreEnv } from "@dynamicagents/agents-core";
import type { SlackEnv } from "@dynamicagents/gates-adapters/slack";
import type { AdminHost } from "./admin/host.js";
import type { AvatarStore } from "./avatar-store.js";
import type { OnboardingHost } from "./onboarding/host.js";

/**
 * The bindings a Slack gate's built-ins read, declared structurally on top of
 * the adapter's. A published package cannot name the deploying gate's generated
 * `Env`; that `Env` satisfies this one with no cast, under the same binding
 * names the gate's `wrangler.jsonc` declares.
 *
 * agents-core also asks for `GATE_ORIGINS`, the gates an agent takes tokens from.
 * A gate has no such variable: its built-ins take tokens from the gate they are
 * part of and from no other, so `./worker.ts` reads it from the gate's address.
 */
export interface SlackBuiltinsEnv
  extends SlackEnv, Omit<CoreEnv, "GATE_ORIGINS"> {
  /** Runs the built-ins' models and generates avatars. */
  AI: Ai;
  AdminHost: DurableObjectNamespace<AdminHost>;
  OnboardingHost: DurableObjectNamespace<OnboardingHost>;
  AvatarStore: DurableObjectNamespace<AvatarStore>;
}

/**
 * What the Durable Object classes extend agents-core's with, whose type asks for
 * `GATE_ORIGINS` whether or not anything reads it. Nothing here does.
 */
export type BuiltinsEnv = SlackBuiltinsEnv & CoreEnv;
