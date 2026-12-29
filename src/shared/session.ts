import type { ThinkModel, TurnConfig, TurnContext } from "@cloudflare/think";
import { ThinkSessionAgent } from "@dynamicagents/agents-harnesses/think";
import type { GatewayCorrelation } from "@dynamicagents/agents-harnesses/think/model";
import type { LanguageModel, ToolSet } from "ai";
import { configOf } from "./config.js";
import type { ObjectEnv } from "./env.js";
import type { BuiltinTenant } from "./identity.js";
import { agentModel, transientChatError, withReasoning } from "./model.js";

/**
 * Which tools a built-in offers: every one but those that change what it is.
 *
 * A built-in's soul is the gate's code, not its users'. Being in the admin
 * channel is permission to manage the registry, not to rewrite what the admin
 * is, and the admin reads text other agents wrote, their cards among it, which
 * a soul edit or an added skill would carry into every later conversation.
 * `definition_read` stays, so a built-in can say what it works by.
 *
 * One agents-core adds later is withheld too, until it is allowed here.
 */
const offered = (tool: string) =>
  !tool.startsWith("definition_") || tool === "definition_read";

/**
 * What every built-in's session shares: one A2A context's conversation, a facet
 * of the tenant's identity, on the model the gate gives that built-in. A tenant
 * names itself and adds its tools.
 */
export abstract class BuiltinSession extends ThinkSessionAgent<ObjectEnv> {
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
    const { id } = configOf(this.tenant).model;
    return agentModel(
      this.env,
      { id, name: this.name },
      { agent: this.tenant, ...call }
    );
  }

  /** The turn the think harness configures, at the model's reasoning effort. */
  override async beforeTurn(ctx: TurnContext): Promise<TurnConfig | void> {
    const { effort } = configOf(this.tenant).model;
    return withReasoning(await super.beforeTurn(ctx), effort);
  }

  /** A turn the platform cut is continued rather than failed. */
  override classifyChatError(error: unknown) {
    return transientChatError(error) ?? super.classifyChatError(error);
  }

  override getTools(): ToolSet {
    return Object.fromEntries(
      Object.entries(super.getTools()).filter(([name]) => offered(name))
    );
  }
}
