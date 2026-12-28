import type { BuiltinsAdapter } from "./adapter.js";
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

/**
 * The text-to-image model Agents Admin makes avatars with.
 *
 * `id` is a model of [Cloudflare's catalog](https://developers.cloudflare.com/ai/models/)
 * that takes a `prompt` and answers with one `image`, spelled as it is there: another
 * provider's (`openai/…`, `google/…`) or a Workers AI one (`@cf/…`).
 *
 * `input` is what else to send it, its size and quality say, in the names that model's
 * own page has: they differ between models, and AI Gateway refuses one it doesn't know.
 */
export interface AvatarModel {
  id: string;
  input?: Record<string, unknown>;
}

/** What a gate decides about Agents Admin. */
export interface AdminConfig extends BuiltinConfig {
  /**
   * Another model for the avatars than OpenAI's `gpt-image-2.6-flare` at medium
   * quality. It replaces that model and its `input` whole.
   */
  avatarModel?: AvatarModel;
}

/** What `createBuiltins` takes. */
export interface BuiltinsConfig {
  /** What the gate's adapter changes in the built-ins, and which ones it has. */
  adapter: BuiltinsAdapter;
  /** Agents Admin: manages the registry, from the admin channel. */
  admin: AdminConfig;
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
export function installConfig(config: BuiltinsConfig): void {
  const { adapter, onboarding } = config;
  if (Boolean(adapter.onboarding) !== Boolean(onboarding)) {
    throw new Error(
      "the built-ins take `onboarding` when the gate's adapter has an onboarding " +
        `agent, and only then: this one has ${onboarding ? "none" : "one, so give it a model"}`
    );
  }
  installed = config;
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
  const config = builtinsConfig()[tenant];
  if (!config) throw new Error(`this gate has no ${tenant} agent`);
  return config;
}
