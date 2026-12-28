import { afterEach, expect, it, vi } from "vitest";
import { testEnv } from "../../test/helpers/env.js";
import { buildReconcileTools } from "./reconcile.js";

afterEach(() => vi.restoreAllMocks());

it("trigger_reconcile starts the workflow for anyone who can DM the concierge", async () => {
  vi.spyOn(testEnv.RECONCILE_WORKFLOW, "create").mockResolvedValue({
    id: "wf-real"
  } as WorkflowInstance);
  const { trigger_reconcile } = buildReconcileTools(testEnv);
  const result = await (
    trigger_reconcile as unknown as { execute: () => Promise<unknown> }
  ).execute();
  expect(result).toEqual({ triggered: true, instanceId: "wf-real" });
});
