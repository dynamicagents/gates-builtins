/**
 * `@dynamicagents/gates-builtins/shared/testing`: the built-ins on a scripted model,
 * for the specs of a gate whose adapter brings its own part of them. A subpath of its
 * own so it cannot enter a runtime graph.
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
