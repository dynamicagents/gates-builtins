import type { GateOptions } from "@dynamicagents/gates-core";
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
   * tools. Nobody can change it from Slack.
   */
  addToSoul?: string;
}

/** What `slackBuiltins` takes. */
export interface SlackBuiltinsConfig extends Record<
  BuiltinTenant,
  BuiltinConfig
> {
  /** The same options object `createGate` is given. */
  options: GateOptions;
  /** Agents Admin: manages the registry, from the admin channel. */
  admin: BuiltinConfig;
  /** The onboarding agent: answers whoever writes to the app directly. */
  onboarding: BuiltinConfig;
}

/**
 * The installed configuration, one per isolate.
 *
 * A module-level slot rather than a value passed along, because its readers are
 * Durable Objects the runtime constructs itself, with no hook to pass anything in.
 * Each of those isolates loads the deploying Worker's entry module, whose top
 * level calls `slackBuiltins`, so the slot is filled before any of them runs.
 */
let installed: SlackBuiltinsConfig | undefined;

export function installConfig(config: SlackBuiltinsConfig): void {
  installed = config;
}

/** The installed configuration. Throws before `slackBuiltins` has run. */
export function builtinsConfig(): SlackBuiltinsConfig {
  if (!installed) {
    throw new Error(
      "the built-ins are not configured: call slackBuiltins at the top level of " +
        "the Worker's entry module, so every isolate that loads it, Durable " +
        "Objects included, has them before it runs"
    );
  }
  return installed;
}
