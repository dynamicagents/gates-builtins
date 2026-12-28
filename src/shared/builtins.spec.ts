import { asSchema, type ToolSet } from "ai";
import { describe, expect, it } from "vitest";
import { testEnv } from "../../test/helpers/env.js";
import { FOO, FOO_ADMIN_ONLY } from "../../test/helpers/foo.js";
import { BUILTINS, OPTIONS } from "../../test/helpers/gate.js";
import type { BuiltinsAdapter } from "./adapter.js";
import { buildAgentAvatarPrompt, buildAvatarPrompt } from "./admin/avatar.js";
import { adminSoul } from "./admin/soul.js";
import { buildAdminTools } from "./admin/tools.js";
import { createBuiltins } from "./builtins.js";
import { onboardingSoul } from "./onboarding/soul.js";
import { buildOnboardingTools } from "./onboarding/tools.js";

/**
 * The built-ins on an adapter this package knows nothing of. `src/slack/` has the
 * specs that run them end to end, on the one adapter there is.
 */

const { admin, onboarding } = BUILTINS;

/** The built-ins of a gate on `adapter`, and the card they publish. */
async function builtinsOn(adapter: BuiltinsAdapter) {
  const builtins = createBuiltins({
    adapter,
    options: OPTIONS,
    admin,
    onboarding: adapter.onboarding && onboarding
  });
  const response = await builtins.routes(
    new Request(`${OPTIONS.publicOrigin}/.well-known/agent-card.json`),
    testEnv
  );
  const card = (await response!.json()) as { description: string };
  return { builtins, card };
}

describe("createBuiltins", () => {
  it("has both agents on an adapter with an onboarding part", async () => {
    const { builtins, card } = await builtinsOn(FOO);
    expect(builtins.agents.map(({ name }) => name)).toEqual([
      "admin",
      "onboarding"
    ]);
    expect(card.description).toContain("`onboarding`");

    // Direct messages are the ones the adapter calls that.
    const identity = (channelId: string) =>
      builtins.identityFor("onboarding", { channelId });
    expect(await identity("private-7")).toMatchObject({
      key: "onboarding:private-7",
      kind: "local"
    });
    expect(await identity("space-7")).toBeNull();
    expect(await identity("D7")).toBeNull();
  });

  it("has Agents Admin alone on an adapter without one", async () => {
    const { builtins, card } = await builtinsOn(FOO_ADMIN_ONLY);
    expect(builtins.agents.map(({ name }) => name)).toEqual(["admin"]);
    expect(card.description).toContain("`admin`");
    expect(card.description).not.toContain("onboarding");

    const channelId = "private-7";
    expect(await builtins.identityFor("admin", { channelId })).toMatchObject({
      key: "admin"
    });
    expect(await builtins.identityFor("onboarding", { channelId })).toBeNull();
  });
});

describe("what the built-ins' models are told", () => {
  it("names no platform but the adapter's own", async () => {
    const tools: ToolSet = {
      ...buildAdminTools({
        adapter: FOO,
        options: OPTIONS,
        verifyEndpoint: () => Promise.reject(new Error("not called"))
      }),
      ...buildOnboardingTools(FOO.onboarding, testEnv)
    };
    const { platform } = FOO.words;
    const told = [
      adminSoul(OPTIONS, FOO.words),
      onboardingSoul(OPTIONS, FOO.words, FOO.onboarding),
      buildAvatarPrompt({ platform }),
      buildAgentAvatarPrompt({ platform, agentName: "analytics" }),
      ...(await Promise.all(
        Object.entries(tools).map(
          async ([name, { description, inputSchema }]) =>
            JSON.stringify([
              name,
              description,
              await asSchema(inputSchema).jsonSchema
            ])
        )
      ))
    ];
    expect(told.length).toBeGreaterThan(10);
    for (const text of told) expect(text).not.toMatch(/slack|<#|<!/i);
  });
});
