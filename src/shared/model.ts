import type { ChatErrorClassification, TurnConfig } from "@cloudflare/think";
import {
  catalogModel,
  gatewayLogFields,
  workersAIModel,
  type AiEnv,
  type GatewayCorrelation
} from "@dynamicagents/agents-harnesses/think/model";
import { isPlatformTransientError } from "agents";
import type { LanguageModel } from "ai";
import type { BuiltinModel } from "./config.js";

/**
 * The model a built-in runs, as its `getModel()` returns it.
 *
 * One function for every call site, because what a call tells AI Gateway about
 * itself has to be spelled the same way everywhere or a log filter on it
 * silently misses the calls that spelled it differently.
 *
 * Which provider is the id's to say: a leading `@` is a Workers AI model, and
 * anything else is the `<provider>/<model>` AI Gateway reaches another provider's
 * model by.
 *
 * `name` is the Durable Object's: every call an object makes re-sends one history,
 * so the prefix cache wants that grain and no finer. Workers AI routes on it, and
 * an `openai/*` model takes it as OpenAI's prompt-cache key.
 *
 * Return this, never the bare id: Think would resolve a string through its own
 * provider, which writes Chat Completions and skips the defaults `catalogModel`
 * puts on a Responses call.
 */
export function agentModel(
  env: AiEnv,
  { id, name }: { id: string; name: string },
  correlation: GatewayCorrelation
): LanguageModel {
  const log = gatewayLogFields(correlation);
  return id.startsWith("@")
    ? workersAIModel(env, { modelId: id, sessionAffinity: name, ...log })
    : catalogModel(env, { slug: id, sessionAffinity: name, ...log });
}

/**
 * The turn the think harness configured, at the reasoning effort the built-in's
 * model sets, or as it was when it sets none.
 *
 * `catalogModel` takes no effort, so it goes on the turn: Think hands a turn's
 * `providerOptions` to the model call, and the `openai` key is what the
 * Responses API reads as `reasoning.effort`. Compaction is not a turn, and the
 * harness summarizes with reasoning off.
 */
export function withReasoning(
  turn: TurnConfig | void,
  effort: BuiltinModel["effort"]
): TurnConfig | void {
  if (effort === undefined) return turn;
  const openai = turn?.providerOptions?.openai as
    Record<string, unknown> | undefined;
  return {
    ...turn,
    providerOptions: {
      ...turn?.providerOptions,
      openai: { ...openai, reasoningEffort: effort }
    }
  };
}

/**
 * A turn the platform cut, as Think's error classification spells it, or
 * `undefined` for an error there is nothing to add about.
 *
 * The harness answers with the bundled context-overflow classifier alone,
 * deliberately: the errors a dropped connection arrives as belong to the provider
 * a deployment chose. The choice matters here: an `openai/*` model goes down AI
 * Gateway's provider-native path, which carries no run id, so nothing replays a
 * stream that dies mid-answer. Without this, that turn ends, its step job fails,
 * and the work resumes only through the workflow's retry of the whole step, at
 * the cost of the partial answer.
 *
 * There is no provider-specific string to match: a disconnect is a transport
 * failure, and `isPlatformTransientError` is the predicate `agents` maintains for
 * exactly that family (connection lost, a superseded isolate, a storage reset, and
 * anything carrying the runtime's retryable flag) over an `Error`, a string or a
 * `cause` chain.
 *
 * The cost, accepted: a permanent error that looks like a disconnect is retried
 * through Think's bounded `chatRecovery` budget before the step fails.
 */
export function transientChatError(
  error: unknown
): ChatErrorClassification | undefined {
  return isPlatformTransientError(error) ? "transient" : undefined;
}
