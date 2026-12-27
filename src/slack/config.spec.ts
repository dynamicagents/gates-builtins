import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { BUILTINS, OPTIONS } from "../../test/helpers/gate.js";
import type { BuiltinModel } from "./config.js";

describe("the built-ins' configuration", () => {
  it("is refused before slackBuiltins has run, saying what to call", async () => {
    vi.resetModules();
    const { builtinsConfig, installConfig } = await import("./config.js");
    expect(() => builtinsConfig()).toThrow(
      /call slackBuiltins at the top level/
    );

    const config = { options: OPTIONS, ...BUILTINS };
    installConfig(config);
    expect(builtinsConfig()).toBe(config);
  });

  it("takes an effort with an OpenAI model and with no other", () => {
    expectTypeOf<{
      id: "openai/luna";
      effort: "max";
    }>().toExtend<BuiltinModel>();
    expectTypeOf<{ id: "@cf/zai-org/glm-5.3" }>().toExtend<BuiltinModel>();
    expectTypeOf<{
      id: "anthropic/claude-opus-5-6";
      effort: "max";
    }>().not.toExtend<BuiltinModel>();
  });
});
