import type { Harness } from "@dynamicagents/agents-core";
import { thinkHarness } from "@dynamicagents/agents-harnesses/think";
import { scriptedModel } from "@dynamicagents/agents-harnesses/think/testing";
import { AdminIdentity, AdminSession } from "../admin/agent.js";
import { OnboardingIdentity, OnboardingSession } from "../onboarding/agent.js";
import { recordedModel, script } from "./model.js";

/**
 * The built-ins on a scripted model.
 *
 * Workers AI has no local mode, so a built-in's real `getModel()` cannot finish a
 * turn in a spec. A test configuration points the `AdminIdentity` and
 * `OnboardingIdentity` bindings at the classes below instead, so everything else
 * (the dispatch, the A2A edge, the task hosts and workflow, the identities, the
 * push callback) runs exactly as deployed, and only what answers the turn is fake.
 */

export class TestAdminSession extends AdminSession {
  override getModel() {
    return recordedModel(this.tenant);
  }
  protected override compactionModel() {
    return scriptedModel(script);
  }
}

export class TestAdminIdentity extends AdminIdentity {
  protected override harness(): Harness {
    return thinkHarness(this, TestAdminSession);
  }
}

export class TestOnboardingSession extends OnboardingSession {
  override getModel() {
    return recordedModel(this.tenant);
  }
  protected override compactionModel() {
    return scriptedModel(script);
  }
}

export class TestOnboardingIdentity extends OnboardingIdentity {
  protected override harness(): Harness {
    return thinkHarness(this, TestOnboardingSession);
  }
}
