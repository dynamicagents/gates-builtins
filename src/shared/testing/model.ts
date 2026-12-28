import type { ThinkModel } from "@cloudflare/think";
import {
  askUser,
  call,
  scriptedModel,
  type MockStep,
  type ModelTurnView
} from "@dynamicagents/agents-harnesses/think/testing";
import { beforeEach, vi } from "vitest";
import type { BuiltinTenant } from "../identity.js";
import { BuiltinSession } from "../session.js";

/** What a scripted built-in says when nothing in its script claims the turn. */
export const SCRIPTED_REPLY = "stubbed agent reply";

/**
 * The turn's words, less the gate's `<turn>` wrapper and any leading mentions, which a
 * platform writes `<@U0123>` or `@name`.
 */
function body(text: string): string {
  const inner = /^<turn\b[^>]*>([\s\S]*)<\/turn>$/.exec(text)?.[1] ?? text;
  return inner.replace(/^(\s*(<@[^>]+>|@\S+))+\s*/, "").trim();
}

function after(text: string, prefix: string): string | undefined {
  return text.startsWith(prefix) ? text.slice(prefix.length) : undefined;
}

/** The text of the most recent tool result, as the model was shown it. */
function lastToolOutput(view: ModelTurnView): string {
  for (const message of [...view.prompt].reverse()) {
    if (message.role !== "tool") continue;
    const part = message.content.find((p) => p.type === "tool-result") as
      { output?: { value: unknown } } | undefined;
    const value = part?.output?.value;
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  return "";
}

/**
 * The script both built-ins follow, keyed on the message that started the turn:
 *
 * - `tool:<name> <json>` calls that tool, then replies with what it returned.
 * - `ask:<question>` asks through `ask_user`, which returns at once, and says
 *   so; the answer is an input of its own, answered like any other.
 * - `boom` fails the step.
 * - anything else is answered with {@link SCRIPTED_REPLY}.
 */
function script(view: ModelTurnView): MockStep {
  const text = body(view.lastUserText);
  if (text === "boom") return { error: "told to fail" };
  const invoke = after(text, "tool:");
  if (invoke !== undefined) {
    if (view.answered) return { text: lastToolOutput(view) };
    const [name, ...rest] = invoke.split(" ");
    return call(name!, rest.length ? JSON.parse(rest.join(" ")) : {});
  }
  const ask = after(text, "ask:");
  if (ask !== undefined) {
    return view.answered ? { text: "asked" } : askUser(ask, ["Yes", "No"]);
  }
  return { text: SCRIPTED_REPLY };
}

/** What one call to a built-in's scripted model was offered. */
export interface ModelOffer {
  agent: BuiltinTenant;
  /** The names of the tools the model could call. */
  tools: string[];
  /** The system prompt, as the model received it. */
  system: string;
}

/**
 * Every call the built-ins' scripted models took. The built-ins run in the spec's
 * own isolate, so plain data both sides read is all it takes.
 */
const offers: ModelOffer[] = [];

/**
 * The calls the built-ins' models took in this case, oldest first: for a spec that
 * reads what a built-in's model sees.
 */
export function modelOffers(): readonly ModelOffer[] {
  return offers;
}

/** {@link script}'s model, recording each call it takes. */
function recordedModel(agent: BuiltinTenant): ThinkModel {
  const model = scriptedModel(script);
  const doStream = model.doStream.bind(model);
  model.doStream = async (options) => {
    offers.push({
      agent,
      tools: (options.tools ?? []).map((t) => t.name),
      system: options.prompt
        .flatMap((m) => (m.role === "system" ? [m.content] : []))
        .join("\n")
    });
    return doStream(options);
  };
  return model;
}

/** The two members of a session that reach a model, and whose session it is. */
interface ScriptedSession {
  readonly tenant: BuiltinTenant;
  getModel(): ThinkModel;
  compactionModel(): ThinkModel;
}

/**
 * Run the built-ins on the scripted model, in every case of the file that calls this.
 *
 * Workers AI has no local mode, so a built-in's own model cannot finish a turn in a
 * spec. Only what answers the turn is replaced: the dispatch, the A2A edge, the task
 * hosts and workflow, the identities, the sessions and the push callback run exactly as
 * deployed.
 */
export function useScriptedModels(): void {
  beforeEach(() => {
    offers.length = 0;
    // The runtime makes the sessions, so their class is the one place to reach them.
    const session = BuiltinSession.prototype as unknown as ScriptedSession;
    vi.spyOn(session, "getModel").mockImplementation(function (
      this: ScriptedSession
    ) {
      return recordedModel(this.tenant);
    });
    vi.spyOn(session, "compactionModel").mockImplementation(() =>
      scriptedModel(script)
    );
  });
}
