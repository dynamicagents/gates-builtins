/**
 * What a gate's adapter changes in the built-ins: everything they need to know of the
 * platform people are on. The rest of `src/shared/` is the same on every gate, and
 * reads this instead of naming a platform.
 *
 * Named after the adapter and not after its platform, as the adapter's own package
 * is. It holds only what the adapters so far differ in, so a new one that differs in
 * something else adds a member here.
 */
export interface BuiltinsAdapter {
  /** The platform's name, as the agents say it: `Slack`. */
  platform: string;

  /**
   * Why a display name somebody chose is refused, in words the model can pass on, or
   * `null` for one that is fine: a name that would notify a whole channel, say.
   * gates-core would make it safe, but it would read differently than they asked for.
   */
  refuseDisplayName(name: string): string | null;

  /**
   * The onboarding agent's part. An adapter that has one gives its gate that
   * built-in; one that leaves it out gives its gate Agents Admin alone.
   */
  onboarding?: OnboardingAdapter;
}

/** What an adapter whose gate has an onboarding agent says about it. */
export interface OnboardingAdapter {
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
}
