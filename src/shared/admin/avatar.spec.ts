import { afterEach, describe, expect, it, vi } from "vitest";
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
  const JPEG = [0xff, 0xd8, 0xff, 0xe0, 1, 250];
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1];
  const WEBP = [..."RIFF1234WEBP"].map((c) => c.charCodeAt(0));
  const base64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));

  afterEach(() => vi.unstubAllGlobals());

  /** An `AI` binding that answers every call with `reply`, and the calls it took. */
  function gateway(reply: Record<string, unknown>) {
    const run = vi.fn(async () => reply);
    return { env: { AI: { run } as unknown as Ai }, run };
  }

  it("asks OpenAI through the default gateway, unless the gate names a model", async () => {
    const { env, run } = gateway({ image: base64(JPEG) });
    // The log fields every other call of the built-ins carries.
    const options = {
      gateway: { id: "default", metadata: CALL, eventId: "task-1" }
    };

    await generateAvatar(env, "a prompt", CALL);
    expect(run).toHaveBeenLastCalledWith(
      "openai/gpt-image-2.6-flare",
      {
        prompt: "a prompt",
        size: "1024x1024",
        quality: "medium",
        output_format: "jpeg"
      },
      options
    );

    // None of the default's input goes to another model, which would refuse it.
    await generateAvatar(env, "a prompt", CALL, { id: "acme/painter" });
    expect(run).toHaveBeenLastCalledWith(
      "acme/painter",
      { prompt: "a prompt" },
      options
    );
  });

  it("fetches the image a model links to", async () => {
    const link = "https://images.example/1.jpg";
    const fetched = vi.fn(async () => new Response(new Uint8Array(JPEG)));
    vi.stubGlobal("fetch", fetched);
    // As Cloudflare's examples show a reply, and as its schemas do.
    for (const reply of [{ result: { image: link } }, { image: link }]) {
      const { env } = gateway(reply);
      const { data, contentType } = await generateAvatar(env, "a prompt", CALL);
      expect([...data]).toEqual(JPEG);
      expect(contentType).toBe("image/jpeg");
    }
    expect(fetched.mock.calls).toEqual([[link], [link]]);
  });

  it.each([
    ["image/jpeg", JPEG],
    ["image/png", PNG],
    ["image/webp", WEBP]
  ])(
    "reads an image in base64, and knows a %s by its bytes",
    async (type, bytes) => {
      for (const image of [
        base64(bytes),
        `data:text/html;base64,${base64(bytes)}`
      ]) {
        const { env } = gateway({ image });
        const { data, contentType } = await generateAvatar(
          env,
          "a prompt",
          CALL
        );
        expect([...data]).toEqual(bytes);
        expect(contentType).toBe(type);
      }
    }
  );

  it("refuses what the gate could not safely serve as an image", async () => {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>";
    const { env } = gateway({ image: `data:image/png;base64,${btoa(svg)}` });
    await expect(generateAvatar(env, "a prompt", CALL)).rejects.toThrow(
      "made something other than a JPEG, PNG or WebP"
    );
  });

  it("says so when there is no image, or its link is dead", async () => {
    const { env } = gateway({ images: [] });
    await expect(generateAvatar(env, "a prompt", CALL)).rejects.toThrow(
      "openai/gpt-image-2.6-flare answered with no image"
    );

    vi.stubGlobal("fetch", async () => new Response(null, { status: 403 }));
    const linked = gateway({ image: "https://images.example/1.jpg" });
    await expect(generateAvatar(linked.env, "a prompt", CALL)).rejects.toThrow(
      "made but not downloaded: 403"
    );
  });
});
