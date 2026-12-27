/**
 * `@dynamicagents/gates-builtins/slack/testing`: what a gate's specs drive its
 * built-ins with, on a scripted model and a stubbed Slack. A subpath of its own so
 * it cannot enter a runtime graph.
 */
export {
  TestAdminIdentity,
  TestAdminSession,
  TestOnboardingIdentity,
  TestOnboardingSession
} from "./agents.js";
export { eventually } from "./eventually.js";
export {
  SCRIPTED_REPLY,
  clearModelOffers,
  modelOffers,
  type ModelOffer
} from "./model.js";
export { stubSlack, type SlackPost, type SlackStub } from "./slack.js";
