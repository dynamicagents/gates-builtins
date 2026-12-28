import type { CoreEnv } from "@dynamicagents/agents-core";
import type { GateEnv } from "@dynamicagents/gates-core";
import type { AdminIdentity } from "./admin/agent.js";
import type { AdminHost } from "./admin/host.js";
import type { AvatarStore } from "./avatar-store.js";
import type { OnboardingIdentity } from "./onboarding/agent.js";
import type { OnboardingHost } from "./onboarding/host.js";

/**
 * The bindings of a gate on any adapter: gates-core's own, and what the built-ins read
 * on top. Declared structurally, because a published package cannot name the deploying
 * gate's generated `Env`; that `Env` satisfies this one with no cast, under the same
 * binding names the gate's `wrangler.jsonc` declares.
 *
 * agents-core also asks for `GATE_ORIGINS`, the gates an agent takes tokens from.
 * A gate has no such variable: its built-ins take tokens from the gate they are
 * part of and from no other, so `./worker.ts` reads it from the gate's address.
 */
export interface BuiltinsEnv extends GateEnv, Omit<CoreEnv, "GATE_ORIGINS"> {
  /** Runs the built-ins' models and generates avatars. */
  AI: Ai;
  /** Runs every task of both agents: agents-core's `OneStepWorkflow`. */
  ONE_STEP_WORKFLOW: Workflow;
  AdminHost: DurableObjectNamespace<AdminHost>;
  AdminIdentity: DurableObjectNamespace<AdminIdentity>;
  AvatarStore: DurableObjectNamespace<AvatarStore>;
  /** Both bound on a gate whose adapter has an onboarding agent. */
  OnboardingHost?: DurableObjectNamespace<OnboardingHost>;
  OnboardingIdentity?: DurableObjectNamespace<OnboardingIdentity>;
}

/**
 * What the Durable Object classes extend agents-core's with, whose type asks for
 * `GATE_ORIGINS` whether or not anything reads it. Nothing here does.
 */
export type ObjectEnv = BuiltinsEnv & CoreEnv;
