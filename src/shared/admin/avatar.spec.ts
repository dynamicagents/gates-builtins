import { describe, it, expect, afterEach, vi } from "vitest";
import { testEnv } from "../../../test/helpers/env.js";
import { avatarPrompt, generateAvatar } from "./avatar.js";

afterEach(() => vi.restoreAllMocks());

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
  it("sends a multipart form body and decodes the base64 image into bytes", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 250, 255]);
    const b64 = btoa(String.fromCharCode(...bytes));
    let model: string | undefined;
    let input:
      { multipart?: { body?: unknown; contentType?: string } } | undefined;
    vi.spyOn(testEnv.AI, "run").mockImplementation((async (
      m: string,
      i: typeof input
    ) => {
      model = m;
      input = i;
      return { image: b64 };
    }) as never);

    const jpeg = await generateAvatar(testEnv.AI, "a prompt");
    expect([...jpeg]).toEqual([...bytes]);

    // The model is called with the multipart envelope FLUX.2 requires.
    expect(model).toBe("@cf/black-forest-labs/flux-2-klein-9b");
    expect(input?.multipart?.body).toBeInstanceOf(ReadableStream);
    expect(input?.multipart?.contentType).toContain("multipart/form-data");
    expect(input?.multipart?.contentType).toContain("boundary=");
  });

  it("throws when the model returns no image data", async () => {
    vi.spyOn(testEnv.AI, "run").mockImplementation((async () => ({})) as never);
    await expect(generateAvatar(testEnv.AI, "a prompt")).rejects.toThrow();
  });
});
