import type { GateOptions } from "@dynamicagents/gates-core";
import type { SlackBuiltinsConfig } from "../../src/slack/index.js";

/** The workspace the specs' gate serves. */
export const TEAM_ID = "T0123456789";

/**
 * What the specs' gate is created with. Neither default is the one the built-ins'
 * text once took for granted, so a soul or a tool that says another gate's fails.
 */
export const OPTIONS: GateOptions = {
  publicOrigin: "https://gate.test",
  adminChannelId: "C0ADMIN0000",
  hitlTtlSeconds: 7 * 24 * 60 * 60,
  defaultTaskDeadlineSeconds: 2 * 60 * 60,
  taskRetentionSeconds: 30 * 24 * 60 * 60,
  defaultContextScope: "thread"
};

/** Another model and another addition for each, so neither can take the other's. */
export const BUILTINS = {
  admin: {
    model: { id: "openai/gpt-6-luna", effort: "max" },
    avatarModel: { id: "acme/painter", input: { shape: "square" } },
    addToSoul: "Every agent name starts with its team, like design-review."
  },
  onboarding: { model: { id: "@cf/zai-org/glm-5.3" } }
} satisfies SlackBuiltinsConfig;
