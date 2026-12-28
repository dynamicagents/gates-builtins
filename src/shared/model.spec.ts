import { generateText } from "ai";
import { describe, expect, it } from "vitest";
import { agentModel, transientChatError, withReasoning } from "./model.js";

type ProviderOptions = Parameters<typeof generateText>[0]["providerOptions"];

/** One OpenAI Responses reply, as the provider's own parser reads it. */
function responsesReply(model: string) {
  return {
    id: "resp_test",
    object: "response",
    created_at: 0,
    status: "completed",
    model,
    output: [
      {
        type: "message",
        id: "msg_test",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: "ok", annotations: [] }]
      }
    ],
    usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 }
  };
}

/**
 * An `AI` binding that records what a model sends it. An `openai/*` id goes down AI
 * Gateway's provider-native path, which is `fetch`; a Workers AI one is a `run`.
 */
function recordingEnv() {
  const fetched: {
    url: string;
    headers: Record<string, string>;
    body: Record<string, unknown>;
  }[] = [];
  const ran: { model: string; options: unknown }[] = [];
  const AI = {
    run: async (model: string, _inputs: unknown, options: unknown) => {
      ran.push({ model, options });
      return Response.json({ response: "ok" });
    },
    fetch: async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      const headers = (init.headers ?? {}) as Record<string, string>;
      fetched.push({ url, headers, body });
      return Response.json(responsesReply(String(body.model)));
    }
  } as unknown as Ai;
  return { env: { AI }, fetched, ran };
}

const NAME = "https://gate.example.com#admin";

describe("agentModel", () => {
  it("sends an openai/ model's turn to OpenAI on the default gateway, at its effort", async () => {
    const { env, fetched, ran } = recordingEnv();
    await generateText({
      model: agentModel(
        env,
        { id: "openai/gpt-6-luna", name: NAME },
        { agent: "admin", taskId: "task-1", phase: "turn" }
      ),
      prompt: "hi",
      // What Think hands the model call from the turn's config. Think types it
      // more loosely than `generateText` does, and passes it through as is.
      providerOptions: withReasoning(undefined, "max")!
        .providerOptions as ProviderOptions
    });

    expect(ran).toEqual([]);
    expect(fetched).toHaveLength(1);
    expect(fetched[0].url).toContain("/gateways/default/openai/");
    expect(fetched[0].url).toContain("responses");
    expect(fetched[0].body).toMatchObject({
      model: "gpt-6-luna",
      // The object's name, so every call it makes shares one prompt cache.
      prompt_cache_key: NAME,
      reasoning: { effort: "max" }
    });
    // The log fields a filter in AI Gateway reads, as the gateway's headers.
    expect(fetched[0].headers["cf-aig-metadata"]).toBe(
      JSON.stringify({ agent: "admin", taskId: "task-1", phase: "turn" })
    );
    expect(fetched[0].headers["cf-aig-event-id"]).toBe("task-1");
  });

  it("runs an @cf/ model on Workers AI, with the same log fields", async () => {
    const { env, fetched, ran } = recordingEnv();
    await generateText({
      model: agentModel(
        env,
        { id: "@cf/zai-org/glm-5.3", name: NAME },
        { agent: "onboarding", taskId: "task-2", phase: "turn" }
      ),
      prompt: "hi"
    });

    expect(fetched).toEqual([]);
    expect(ran).toHaveLength(1);
    expect(ran[0]).toMatchObject({
      model: "@cf/zai-org/glm-5.3",
      options: {
        gateway: {
          id: "default",
          metadata: { agent: "onboarding", taskId: "task-2", phase: "turn" }
        }
      }
    });
  });
});

describe("withReasoning", () => {
  it("leaves a turn alone when the model sets no effort", () => {
    const turn = { activeTools: ["read"] };
    expect(withReasoning(turn, undefined)).toBe(turn);
    expect(withReasoning(undefined, undefined)).toBeUndefined();
  });

  it("puts the effort beside whatever the turn already carries", () => {
    expect(
      withReasoning(
        {
          activeTools: ["read"],
          providerOptions: {
            cloudflare: { sessionAffinity: "x" },
            openai: { store: false }
          }
        },
        "high"
      )
    ).toEqual({
      activeTools: ["read"],
      providerOptions: {
        cloudflare: { sessionAffinity: "x" },
        openai: { store: false, reasoningEffort: "high" }
      }
    });
  });
});

describe("transientChatError", () => {
  it("continues a turn whose connection the platform dropped", () => {
    const dropped = new Error("Network connection lost.");
    expect(transientChatError(dropped)).toBe("transient");
    expect(
      transientChatError(new Error("stream failed", { cause: dropped }))
    ).toBe("transient");
  });

  it("has nothing to add about an application error", () => {
    expect(transientChatError(new Error("Invalid tool input"))).toBeUndefined();
  });
});
