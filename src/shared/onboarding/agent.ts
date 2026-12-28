import type { DefinitionDefaults, Harness } from "@dynamicagents/agents-core";
import { StepAgent } from "@dynamicagents/agents-core/agent";
import { thinkHarness } from "@dynamicagents/agents-harnesses/think";
import { gateOptions } from "@dynamicagents/gates-core/agents";
import type { ToolSet } from "ai";
import { builtinsConfig, configOf, onboardingAdapter } from "../config.js";
import type { BuiltinsEnv, ObjectEnv } from "../env.js";
import { BuiltinHost } from "../host.js";
import { BuiltinSession } from "../session.js";
import { withAddition } from "../soul.js";
import { onboardingSoul } from "./soul.js";
import { onboardingTools } from "./tools.js";

/** Onboarding's conversation in one A2A context, with the directory tool. */
export class OnboardingSession extends BuiltinSession {
  protected readonly tenant = "onboarding";

  override getTools(): ToolSet {
    return { ...super.getTools(), ...onboardingTools };
  }
}

/**
 * The onboarding concierge: one per direct-message channel
 * (`{origin}#onboarding:{dmChannelId}`), which is one per person. The job, the
 * A2A task and the sessions are agents-core's; this is its soul, a memory of the
 * person, and the session above.
 */
export class OnboardingIdentity extends StepAgent<ObjectEnv> {
  protected readonly memory = true;

  protected definitionDefaults(): DefinitionDefaults {
    const { adminChannelId } = gateOptions();
    return {
      soul: withAddition(
        onboardingSoul(
          builtinsConfig().adapter.platform,
          onboardingAdapter().linkChannel(adminChannelId)
        ),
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
