import type { BuiltinsEnv } from "../env.js";
import { BuiltinHost } from "../host.js";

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
