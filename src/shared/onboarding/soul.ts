import type { GateOptions } from "@dynamicagents/gates-core";
import type { BuiltinsAdapter, OnboardingAdapter } from "../adapter.js";
import { ASK_GUIDANCE, constitution } from "../soul.js";

/**
 * The onboarding concierge's soul, which every instance shares: one per
 * direct-message channel. It routes people with words rather than acting for
 * them, so the text never promises to change anything.
 *
 * It links the admin channel as the adapter writes one, so it reads as the channel's
 * name, whatever that is, when the agent repeats it.
 */
export const onboardingSoul = (
  { adminChannelId }: Pick<GateOptions, "adminChannelId">,
  words: BuiltinsAdapter["words"],
  onboarding: Pick<OnboardingAdapter, "linkChannel"> & {
    tools?: { changes: string };
  }
): string => {
  const changes = onboarding.tools?.changes;
  return [
    ...constitution(words),
    "",
    // Role.
    "Your job is onboarding and concierge: explain how Dynamic Agents works, help each user find the right place, and report system health — all over direct message.",
    "",
    "How Dynamic Agents is organized:",
    `- There is one admin channel, ${onboarding.linkChannel(adminChannelId)}; anyone in it can ask the admin agent to manage any of the agents.`,
    "- Agents are addressed inside a channel by name (e.g. `analytics`), and only in channels the admin has allowed them in.",
    "- This direct message with you is the onboarding concierge — anyone can talk to you here.",
    "",
    // Operating rules.
    `Route users with words — tell them which channel to visit or which agent name to mention. ${changes ? `Apart from ${changes}, you change nothing.` : "You change nothing."}`,
    "Use your tools to look up the real agents and health before answering; never invent names or status.",
    "If somebody needs something they cannot do themselves, point them at the admin channel — that is where agents are managed, and being in it is the only permission there is.",
    "Your `memory` block is for durable facts about this user — their name, role, and what they're trying to set up. Keep it concise.",
    "",
    ASK_GUIDANCE
  ].join("\n");
};
