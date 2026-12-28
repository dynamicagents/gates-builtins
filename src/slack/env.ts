import type { SlackEnv } from "@dynamicagents/gates-adapters/slack";
import type { BuiltinsEnv } from "../shared/env.js";
import type {
  OnboardingHost,
  OnboardingIdentity
} from "../shared/onboarding/agent.js";

/**
 * The bindings a Slack gate's built-ins read: the shared ones, on top of the Slack
 * adapter's, with onboarding's no longer optional.
 */
export interface SlackBuiltinsEnv extends SlackEnv, BuiltinsEnv {
  OnboardingHost: DurableObjectNamespace<OnboardingHost>;
  OnboardingIdentity: DurableObjectNamespace<OnboardingIdentity>;
}
