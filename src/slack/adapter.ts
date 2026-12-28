import {
  hasSlackBroadcast,
  sanitizeSlackText
} from "@dynamicagents/gates-adapters/slack";
import type { BuiltinsAdapter } from "../shared/adapter.js";
import type { SlackBuiltinsEnv } from "./env.js";
import { buildReconcileTools } from "./reconcile.js";

/** A direct message's id on Slack: `D…`, where a channel is `C…` or `G…`. */
const DIRECT_MESSAGE = /^D[A-Z0-9]+$/;

/** What the Slack adapter changes in the built-ins, and adds to them. */
export const slackBuiltinsAdapter = {
  words: { platform: "Slack", workspace: "Slack workspace" },

  sanitize: sanitizeSlackText,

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
    linkChannel: (channelId) => `<#${channelId}>`,
    tools: {
      build: buildReconcileTools,
      changes: "`trigger_reconcile`, which asks for a directory sync"
    }
  }
} satisfies BuiltinsAdapter<SlackBuiltinsEnv>;
