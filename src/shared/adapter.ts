import type { ToolSet } from "ai";
import type { BuiltinsEnv } from "./env.js";

/**
 * What a gate's adapter changes in the built-ins, or adds to them: everything they
 * need to know of the platform people are on. The rest of `src/shared/` is the same
 * on every gate, and reads this instead of naming a platform.
 *
 * Named after the adapter and not after its platform, as the adapter's own package
 * is. It holds only what the adapters so far differ in, so a new one that differs in
 * something else adds a member here.
 */
export interface BuiltinsAdapter<Env extends BuiltinsEnv = BuiltinsEnv> {
  /** The words the souls, the tools and the avatar prompts use for the platform. */
  words: {
    /** Its name: `Slack`. */
    platform: string;
    /** What the people on it share, by its own word for one: `Slack workspace`. */
    workspace: string;
  };

  /**
   * The gate adapter's own `sanitize`. gates-core stores a display name as this
   * leaves it, so the admin judges one the same way.
   */
  sanitize(text: string): string;

  /**
   * Why a display name somebody chose is refused, in words the model can pass on, or
   * `null` for one that is fine: a name that would notify a whole channel, say.
   * {@link sanitize} would make it safe, but it would read differently than they
   * asked for.
   */
  refuseDisplayName(name: string): string | null;

  /**
   * The onboarding agent's part. An adapter that has one gives its gate that
   * built-in; one that leaves it out gives its gate Agents Admin alone.
   */
  onboarding?: OnboardingAdapter<Env>;
}

/** What an adapter whose gate has an onboarding agent says about it. */
export interface OnboardingAdapter<Env extends BuiltinsEnv = BuiltinsEnv> {
  /**
   * Whether a channel is one person's direct messages with the gate, going by its
   * id: onboarding answers there and nowhere else.
   *
   * It must refuse every string that is not such an id. The id is half of the key
   * onboarding's memory is kept under, and this is all that judges that key.
   */
  isDirectMessage(channelId: string): boolean;

  /** A channel, written so that people read its name: `<#C0123456789>` on Slack. */
  linkChannel(channelId: string): string;

  /** Tools of this adapter's own, beside the one every onboarding agent has. */
  tools?: {
    build(env: Env): ToolSet;
    /**
     * What they change, for a soul that says onboarding changes nothing else. It
     * completes "Apart from …, you change nothing."
     */
    changes: string;
  };
}
