import { TaskHost, type A2ACopy } from "@dynamicagents/agents-core/task";
import type { Reconcile } from "@dynamicagents/agents-core/workflow";
import type { BuiltinsEnv, ObjectEnv } from "./env.js";

/**
 * What a person reads when a task ends without an answer. A `failed` task is
 * posted with the gate's own "⚠️ *Agent* (failed):" prefix, so the apology is said
 * once, there.
 */
const copy: A2ACopy = {
  failed: "I couldn't finish that request. Check the error logs for details.",
  emptyReply:
    "I finished, but had nothing to report. Ask again if you expected an answer."
};

/**
 * How a built-in's step bounds each wait for its next event: agents-core's
 * `reconcile`, which ships no numbers because the cost of a late wake is the
 * consumer's to weigh.
 *
 * A wait gives up after `afterMs` and pulls both writers over RPC; one that
 * finds nothing owed doubles the next, up to `maxMs`, and anything arriving
 * resets it to `afterMs`. Workflows can accept a `sendEvent` that never wakes the
 * instance, and this is what bounds the cost of one: a delay of at most `maxMs`
 * rather than a task that never ends. Long enough that a healthy task does not pay
 * for pulls it does not need, short enough that nobody waits out a working day.
 */
const TASK_RECONCILE: Reconcile = {
  afterMs: 5 * 60_000,
  maxMs: 30 * 60_000
};

/**
 * What every built-in's task host shares: it owns each A2A task the gate hands
 * the built-in, and agents-core's `OneStepWorkflow` runs it. A tenant names its two
 * bindings. agents-core finds all three by name, as a task runs, so each is a key of
 * `BuiltinsEnv`: a binding that type leaves out does not compile here.
 */
export abstract class BuiltinHost extends TaskHost<ObjectEnv> {
  protected readonly copy = copy;
  protected readonly workflowBinding: keyof BuiltinsEnv = "ONE_STEP_WORKFLOW";
  protected readonly reconcile = TASK_RECONCILE;
}
