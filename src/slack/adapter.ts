import { hasSlackBroadcast } from "@dynamicagents/gates-adapters/slack";
import type { BuiltinsAdapter } from "../shared/adapter.js";

/** A direct message's id on Slack: `D…`, where a channel is `C…` or `G…`. */
const DIRECT_MESSAGE = /^D[A-Z0-9]+$/;

/** What the Slack adapter changes in the built-ins. */
export const slackBuiltinsAdapter = {
  platform: "Slack",

  // Either spelling, `<!channel>` or a plain `@channel`. Channel-wide mentions are
  // all this and the adapter guard against: a name is made safe to render in Slack,
  // and nothing more.
  refuseDisplayName: (name) =>
    hasSlackBroadcast(name)
      ? "Display name cannot contain a channel-wide mention — @channel, @here, " +
        "@everyone, or their <!channel> / <!subteam^…> form. They would notify " +
        "everyone in the channel."
      : null,

  onboarding: {
    isDirectMessage: (channelId) => DIRECT_MESSAGE.test(channelId),
    linkChannel: (channelId) => `<#${channelId}>`
  }
} satisfies BuiltinsAdapter;
