import { describe, expect, it } from "vitest";
import { avatarPrompt, generateAvatar } from "./avatar.js";

describe("avatarPrompt", () => {
  it("names the platform, whose avatar it is, and the caller's art direction", () => {
    const prompt = avatarPrompt("Bar", "a painter.", " teal owl ");
    expect(prompt).toContain("Bar avatar for a painter. teal owl Flat vector");
  });

  it("omits absent instructions without leaving a gap", () => {
    expect(avatarPrompt("Bar", "a painter.")).toContain(
      "for a painter. Flat vector"
    );
  });
});

describe("generateAvatar", () => {
  const CALL = { agent: "admin", taskId: "task-1", phase: "turn" } as const;

  /** An `AI` binding that records each request and answers it with `reply`. */
  function gateway(reply: () => Response) {
    const fetched: { url: string; init: RequestInit }[] = [];
    const AI = {
      fetch: async (url: string, init: RequestInit) => {
        fetched.push({ url, init });
        return reply();
      }
    } as unknown as Ai;
    return { env: { AI }, fetched };
  }

  it("asks OpenAI for a JPEG through the default gateway, and returns its bytes", async () => {
    const bytes = [0xff, 0xd8, 0xff, 0xe0, 1, 250];
    const { env, fetched } = gateway(() =>
      Response.json({
        created: 0,
        data: [{ b64_json: btoa(String.fromCharCode(...bytes)) }]
      })
    );

    const jpeg = await generateAvatar(env, "a prompt", CALL);
    expect([...jpeg]).toEqual(bytes);

    expect(fetched).toHaveLength(1);
    const { url, init } = fetched[0];
    expect(url).toContain("/gateways/default/openai/");
    expect(url).toContain("images/generations");
    expect(JSON.parse(String(init.body))).toEqual({
      model: "gpt-image-2.6-flare",
      prompt: "a prompt",
      n: 1,
      size: "1024x1024",
      quality: "medium",
      output_format: "jpeg"
    });
    const headers = new Headers(init.headers);
    // The placeholder key stays in the Worker, so what the gateway holds pays.
    expect(headers.has("authorization")).toBe(false);
    // The log fields every other call of the built-ins carries.
    expect(headers.get("cf-aig-metadata")).toBe(JSON.stringify(CALL));
    expect(headers.get("cf-aig-event-id")).toBe("task-1");
  });

  it("fails with OpenAI's own words when it refuses the prompt", async () => {
    const { env, fetched } = gateway(() =>
      Response.json(
        {
          error: {
            message: "Rejected by the safety system.",
            type: "image_generation_user_error",
            param: null,
            code: "moderation_blocked"
          }
        },
        { status: 400 }
      )
    );
    await expect(generateAvatar(env, "a prompt", CALL)).rejects.toThrow(
      "Rejected by the safety system."
    );
    // The same prompt would be refused again.
    expect(fetched).toHaveLength(1);
  });
});
