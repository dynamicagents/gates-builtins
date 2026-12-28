import type { BuiltinsAdapter } from "../../src/shared/index.js";

/**
 * An adapter nobody has: "foo", for a platform called Bar. The specs of `src/shared/`
 * run on it, so that a word, an id or a rule of Slack's left in there fails. Nothing
 * about it looks like Slack: not its ids, its links, or the names it refuses.
 */
export const FOO = {
  platform: "Bar",
  refuseDisplayName: (name) =>
    name.includes("*all*") ? "A name cannot call *all*." : null,
  onboarding: {
    isDirectMessage: (channelId) => /^private-[0-9]+$/.test(channelId),
    linkChannel: (channelId) => `[[${channelId}]]`
  }
} satisfies BuiltinsAdapter;

/** The same adapter, for a platform nobody writes to a gate directly on. */
export const FOO_ADMIN_ONLY: BuiltinsAdapter = {
  ...FOO,
  onboarding: undefined
};
