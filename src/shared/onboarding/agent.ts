import type { DefinitionDefaults, Harness } from "@dynamicagents/agents-core";
import { StepAgent } from "@dynamicagents/agents-core/agent";
import { thinkHarness } from "@dynamicagents/agents-harnesses/think";
import type { ToolSet } from "ai";
import { builtinsConfig, configOf, onboardingAdapter } from "../config.js";
import type { ObjectEnv } from "../env.js";
import { BuiltinSession } from "../session.js";
import { withAddition } from "../soul.js";
import { onboardingSoul } from "./soul.js";
import { buildOnboardingTools } from "./tools.js";

/**
 * Onboarding's conversation in one A2A context, with the directory tool and what the
 * gate's adapter adds.
 */
export class OnboardingSession extends BuiltinSession {
  protected readonly tenant = "onboarding";

  override getTools(): ToolSet {
    return {
      ...super.getTools(),
      ...buildOnboardingTools(onboardingAdapter(), this.env)
    };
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
  protected readonly auth = "api";

  protected definitionDefaults(): DefinitionDefaults {
    const { adapter, options } = builtinsConfig();
    return {
      soul: withAddition(
        onboardingSoul(options, adapter.words, onboardingAdapter()),
        configOf("onboarding").addToSoul
      )
    };
  }

  protected harness(): Harness {
    return thinkHarness(this, OnboardingSession);
  }
}
