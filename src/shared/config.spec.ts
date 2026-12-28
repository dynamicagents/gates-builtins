import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { FOO, FOO_ADMIN_ONLY } from "../../test/helpers/foo.js";
import { BUILTINS, OPTIONS } from "../../test/helpers/gate.js";
import type { BuiltinModel } from "./config.js";

describe("the built-ins' configuration", () => {
  it("is refused before the built-ins are created, saying what to call", async () => {
    vi.resetModules();
    const { builtinsConfig, installConfig } = await import("./config.js");
    expect(() => builtinsConfig()).toThrow(
      /create them \(`slackBuiltins`, on a Slack gate\) at the top level/
    );

    const config = { adapter: FOO, options: OPTIONS, ...BUILTINS };
    installConfig(config);
    expect(builtinsConfig()).toBe(config);
  });

  it("has an onboarding agent when the adapter does, and only then", async () => {
    vi.resetModules();
    const { configOf, installConfig, onboardingAdapter } =
      await import("./config.js");
    const { admin, onboarding } = BUILTINS;

    expect(() =>
      installConfig({ adapter: FOO, options: OPTIONS, admin })
    ).toThrow(/missing `onboarding`/);
    expect(() =>
      installConfig({
        adapter: FOO_ADMIN_ONLY,
        options: OPTIONS,
        admin,
        onboarding
      })
    ).toThrow(/adapter has no onboarding agent/);

    installConfig({ adapter: FOO_ADMIN_ONLY, options: OPTIONS, admin });
    expect(configOf("admin")).toBe(admin);
    expect(() => configOf("onboarding")).toThrow(/no onboarding agent/);
    expect(() => onboardingAdapter()).toThrow(/no onboarding agent/);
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
