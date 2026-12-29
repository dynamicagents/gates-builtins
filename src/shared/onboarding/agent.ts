import type { TurnConfig, TurnContext } from "@cloudflare/think";
import type { DefinitionDefaults, Harness } from "@dynamicagents/agents-core";
import {
  ASK_USER_TOOL_NAME,
  StepAgent
} from "@dynamicagents/agents-core/agent";
import {
  SEARCH_HISTORY_TOOL_NAME,
  thinkHarness
} from "@dynamicagents/agents-harnesses/think";
import type { ToolSet } from "ai";
import { builtinsConfig, configOf } from "../config.js";
import type { BuiltinsEnv, ObjectEnv } from "../env.js";
import { BuiltinHost } from "../host.js";
import { BuiltinSession } from "../session.js";
import { withAddition } from "../soul.js";
import { onboardingSoul } from "./soul.js";
import { onboardingTools } from "./tools.js";

/**
 * All that onboarding is offered. A list of what it may have, unlike the admin's: it
 * answers whoever writes to the gate, so a tool the harness or Think adds later stays
 * out of its reach, and out of every call to its model, until it is named here.
 */
const OFFERED = [
  ...Object.keys(onboardingTools),
  ASK_USER_TOOL_NAME,
  SEARCH_HISTORY_TOOL_NAME
];

/**
 * What Think adds to the prompt of an agent whose tools include its file tools. It
 * looks at the tools there are and not at the ones offered, so it says this to
 * onboarding too, which is offered none of them.
 */
export const FILE_TOOLS_LINE =
  "- You can inspect and edit the agent workspace using the available file tools.\n";

/** Onboarding's conversation in one A2A context: one direct message, start to end. */
export class OnboardingSession extends BuiltinSession {
  protected readonly tenant = "onboarding";

  override getTools(): ToolSet {
    return { ...super.getTools(), ...onboardingTools };
  }

  /**
   * Here and not in `getTools`, which Think adds its own file tools to. The
   * harness's answer goes last: it offers a run that has ended no tools at all.
   */
  override async beforeTurn(ctx: TurnContext): Promise<TurnConfig> {
    return {
      activeTools: OFFERED,
      instructions: ctx.system.replace(FILE_TOOLS_LINE, ""),
      ...(await super.beforeTurn(ctx))
    };
  }
}

/**
 * The onboarding concierge: one per direct-message channel
 * (`{origin}#onboarding:{dmChannelId}`), which is one per person. The job, the
 * A2A task and the sessions are agents-core's; this is its soul, and the session above.
 *
 * It keeps no memory: what it knows of a person is their conversation, which is one for
 * the whole direct message (`BUILTIN_AGENTS` in `../identity.ts`).
 */
export class OnboardingIdentity extends StepAgent<ObjectEnv> {
  protected readonly memory = false;

  protected definitionDefaults(): DefinitionDefaults {
    return {
      soul: withAddition(
        onboardingSoul(builtinsConfig().adapter.platform),
        configOf("onboarding").addToSoul
      )
    };
  }

  protected harness(): Harness {
    return thinkHarness(this, OnboardingSession);
  }
}

/**
 * Onboarding's task host, whose tasks run on `OnboardingIdentity`. One per
 * direct-message channel, named by the caller scope agents-core composes from the
 * gate's origin and the identity key the gate mints
 * (`{origin}#onboarding:{dmChannelId}`).
 */
export class OnboardingHost extends BuiltinHost {
  protected readonly hostBinding: keyof BuiltinsEnv = "OnboardingHost";
  protected readonly stepAgentBinding: keyof BuiltinsEnv = "OnboardingIdentity";
}
