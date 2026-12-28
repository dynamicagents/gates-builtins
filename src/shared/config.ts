import type { GateOptions } from "@dynamicagents/gates-core";
import type { BuiltinsAdapter, OnboardingAdapter } from "./adapter.js";
import type { BuiltinsEnv } from "./env.js";
import type { BuiltinTenant } from "./identity.js";

/**
 * The chat model a built-in runs. It must support function calling.
 *
 * `id` is a Workers AI model (`@cf/…`) or another provider's, spelled the way AI
 * Gateway does (`openai/…`). Both are reached over the `AI` binding, so there is no
 * provider key in the Worker.
 *
 * `effort` is how hard the model reasons, in OpenAI's own words for it. It is an
 * option of OpenAI's and nobody else's, so it goes only with an `openai/…` id: on
 * any other it would be dropped, and the model would run at its default depth
 * without anything saying so.
 */
export type BuiltinModel =
  { id: `openai/${string}`; effort?: string } | { id: string; effort?: never };

/** What a gate decides about one of its built-ins. */
export interface BuiltinConfig {
  model: BuiltinModel;
  /**
   * Text to add at the end of the built-in's soul, which is its system prompt,
   * under a heading of its own: house rules, or what the people here should know.
   * It adds and never replaces, because the soul also explains the built-in's
   * tools. Nobody can change it by talking to the built-in.
   */
  addToSoul?: string;
}

/** What `createBuiltins` takes. */
export interface BuiltinsConfig<Env extends BuiltinsEnv = BuiltinsEnv> {
  /** What the gate's adapter changes in the built-ins, and which ones it has. */
  adapter: BuiltinsAdapter<Env>;
  /** The same options object `createGate` is given. */
  options: GateOptions;
  /** Agents Admin: manages the registry, from the admin channel. */
  admin: BuiltinConfig;
  /**
   * The onboarding agent: answers whoever writes to the gate directly. Given when
   * the adapter has one, and only then.
   */
  onboarding?: BuiltinConfig;
}

/**
 * The installed configuration, one per isolate.
 *
 * A module-level slot rather than a value passed along, because its readers are
 * Durable Objects the runtime constructs itself, with no hook to pass anything in.
 * Each of those isolates loads the deploying Worker's entry module, whose top
 * level creates the built-ins, so the slot is filled before any of them runs.
 */
let installed: BuiltinsConfig | undefined;

/**
 * Fill the slot. The adapter's part and the gate's are written by different people,
 * so an onboarding agent only one of them has is refused here, as the Worker loads,
 * and not when somebody first writes to it.
 */
export function installConfig<Env extends BuiltinsEnv>(
  config: BuiltinsConfig<Env>
): void {
  if (config.adapter.onboarding && !config.onboarding) {
    throw new Error(
      "the built-ins are missing `onboarding`: this gate's adapter has an " +
        "onboarding agent, so give it a model"
    );
  }
  if (config.onboarding && !config.adapter.onboarding) {
    throw new Error(
      "the built-ins were given `onboarding`, and this gate's adapter has no " +
        "onboarding agent"
    );
  }
  installed = config as BuiltinsConfig;
}

/** The installed configuration. Throws before the built-ins have been created. */
export function builtinsConfig(): BuiltinsConfig {
  if (!installed) {
    throw new Error(
      "the built-ins are not configured: create them (`slackBuiltins`, on a Slack " +
        "gate) at the top level of the Worker's entry module, so every isolate " +
        "that loads it, Durable Objects included, has them before it runs"
    );
  }
  return installed;
}

/** What the gate decided about one of its built-ins. Throws for one it hasn't got. */
export function configOf(tenant: BuiltinTenant): BuiltinConfig {
  return present(builtinsConfig()[tenant], tenant);
}

/** The adapter's part of the onboarding agent. Throws on a gate without one. */
export function onboardingAdapter(): OnboardingAdapter {
  return present(builtinsConfig().adapter.onboarding, "onboarding");
}

function present<T>(value: T | undefined, tenant: BuiltinTenant): T {
  if (!value) throw new Error(`this gate has no ${tenant} agent`);
  return value;
}
