import type { ThinkModel, TurnConfig, TurnContext } from "@cloudflare/think";
import { ThinkSessionAgent } from "@dynamicagents/agents-harnesses/think";
import type { GatewayCorrelation } from "@dynamicagents/agents-harnesses/think/model";
import type { LanguageModel, ToolSet } from "ai";
import { builtinsConfig } from "./config.js";
import type { BuiltinsEnv } from "./env.js";
import type { BuiltinTenant } from "./identity.js";
import { agentModel, transientChatError, withReasoning } from "./model.js";

/**
 * The Definition tools a built-in withholds: every one that changes it.
 *
 * A built-in's soul is the gate's code, not its users'. Being in the admin
 * channel is permission to manage the registry, not to rewrite what the admin
 * is, and the admin reads text other agents wrote, their cards among it, which
 * a soul edit or an added skill would carry into every later conversation.
 * `definition_read` stays, so a built-in can say what it works by.
 *
 * agents-core exports none of these names, so they are spelled here, and
 * `src/slack/builtins.spec.ts` asserts which `definition_*` tools a built-in's
 * model is offered: a tool it adds or renames shows up there.
 */
const WITHHELD_DEFINITION_TOOLS: ReadonlySet<string> = new Set([
  "definition_set_soul",
  "definition_add_skill",
  "definition_remove_skill",
  "definition_add_mcp",
  "definition_remove_mcp"
]);

/** `tools` without the ones {@link WITHHELD_DEFINITION_TOOLS} names. */
function withoutDefinitionEdits(tools: ToolSet): ToolSet {
  return Object.fromEntries(
    Object.entries(tools).filter(
      ([name]) => !WITHHELD_DEFINITION_TOOLS.has(name)
    )
  );
}

/**
 * What every built-in's session shares: one A2A context's conversation, a facet
 * of the tenant's identity, on the model the gate gives that built-in. A tenant
 * names itself and adds its tools.
 */
export abstract class BuiltinSession extends ThinkSessionAgent<BuiltinsEnv> {
  /** Which built-in this is: whose model it runs, and what its calls are tagged with. */
  protected abstract readonly tenant: BuiltinTenant;

  /**
   * The history estimate past which a session compacts, and the recent tail
   * compaction keeps word for word.
   *
   * **The two move together.** Compaction summarizes what lies before the tail, so
   * a threshold not comfortably above the tail leaves nothing to summarize and
   * every later turn pays for a wasted summarizer call. A tail of roughly a third
   * of the threshold keeps the middle worth compressing.
   *
   * The whole history is re-sent on every tool step, so this ceiling, and not the
   * model's far larger context window, is what a turn's latency and cost scale with.
   */
  protected readonly compactAfterTokens = 12_000;
  protected readonly keepRecentTokens = 4_000;

  override getModel(): ThinkModel {
    return this.#model({ taskId: this.turnTaskId(), phase: "turn" });
  }

  /** Compaction runs over a history every task shares, so it has no task. */
  protected override compactionModel(): LanguageModel {
    return this.#model({ phase: "compaction" });
  }

  #model(call: Omit<GatewayCorrelation, "agent">): LanguageModel {
    const { id } = builtinsConfig()[this.tenant].model;
    return agentModel(
      this.env,
      { id, name: this.name },
      { agent: this.tenant, ...call }
    );
  }

  /** The turn the think harness configures, at the model's reasoning effort. */
  override async beforeTurn(ctx: TurnContext): Promise<TurnConfig | void> {
    const { effort } = builtinsConfig()[this.tenant].model;
    return withReasoning(await super.beforeTurn(ctx), effort);
  }

  /** A turn the platform cut is continued rather than failed. */
  override classifyChatError(error: unknown) {
    return transientChatError(error) ?? super.classifyChatError(error);
  }

  override getTools(): ToolSet {
    return withoutDefinitionEdits(super.getTools());
  }
}
