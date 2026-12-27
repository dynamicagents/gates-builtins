import { slackAdapter } from "@dynamicagents/gates-adapters/slack";
import { createGate } from "@dynamicagents/gates-core/worker";
import { slackBuiltins, type SlackBuiltinsEnv } from "../src/slack/index.js";
import { BUILTINS, OPTIONS, TEAM_ID } from "./helpers/gate.js";

/**
 * The host Worker the test pool boots: a Slack gate wired as the README says, on
 * the bindings in `wrangler.jsonc`. `vitest.config.ts` points the two identity
 * bindings at the scripted classes of the package's own test kit, as a gate's
 * specs do.
 */
const gate = createGate<SlackBuiltinsEnv>({
  adapter: slackAdapter({ teamId: TEAM_ID }),
  builtins: slackBuiltins({ options: OPTIONS, ...BUILTINS }),
  options: OPTIONS
});

export {
  CancelWorkflow,
  GateRegistry,
  MessageWorkflow
} from "@dynamicagents/gates-core/worker";
export { ReconcileWorkflow } from "@dynamicagents/gates-adapters/slack";
export { OneStepWorkflow } from "@dynamicagents/agents-core/workflow";
export {
  AdminHost,
  AdminIdentity,
  AdminSession,
  AvatarStore,
  OnboardingHost,
  OnboardingIdentity,
  OnboardingSession
} from "../src/slack/index.js";
export {
  TestAdminIdentity,
  TestAdminSession,
  TestOnboardingIdentity,
  TestOnboardingSession
} from "../src/slack/testing/index.js";

export default {
  fetch: gate.fetch
} satisfies ExportedHandler<SlackBuiltinsEnv>;
