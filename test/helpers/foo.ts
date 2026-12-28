import { tool } from "ai";
import { z } from "zod";
import type {
  BuiltinsAdapter,
  OnboardingAdapter
} from "../../src/shared/index.js";

/**
 * An adapter nobody has: "foo", for a platform called Bar. The specs of `src/shared/`
 * run on it, so that a word, an id or a rule of Slack's left in there fails. Nothing
 * about it looks like Slack: not its ids, its links, or the names it refuses.
 */
const onboarding: OnboardingAdapter = {
  isDirectMessage: (channelId) => /^private-[0-9]+$/.test(channelId),
  linkChannel: (channelId) => `[[${channelId}]]`,
  tools: {
    build: () => ({
      foo_refresh: tool({
        description: "Refresh what the gate knows of Bar.",
        inputSchema: z.object({}),
        execute: () => ({ refreshed: true })
      })
    }),
    changes: "`foo_refresh`, which refreshes the directory"
  }
};

export const FOO = {
  words: { platform: "Bar", workspace: "Bar space" },
  sanitize: (text) => text.replace(/\p{Cc}/gu, ""),
  refuseDisplayName: (name) =>
    name.includes("*all*") ? "A name cannot call *all*." : null,
  onboarding
} satisfies BuiltinsAdapter;

/** The same adapter, for a platform nobody writes to a gate directly on. */
export const FOO_ADMIN_ONLY: BuiltinsAdapter = {
  ...FOO,
  onboarding: undefined
};
