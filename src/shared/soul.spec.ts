import { describe, expect, it } from "vitest";
import { FOO } from "../../test/helpers/foo.js";
import { OPTIONS } from "../../test/helpers/gate.js";
import { adminSoul } from "./admin/soul.js";
import { onboardingSoul } from "./onboarding/soul.js";
import { withAddition } from "./soul.js";

describe("the souls", () => {
  it("tell the admin the defaults its own gate gives an agent", () => {
    const soul = adminSoul(
      { defaultTaskDeadlineSeconds: 90 * 60, defaultContextScope: "agent" },
      FOO.words
    );
    expect(soul).toContain("the agent gets the default, 90 minutes;");
    expect(soul).toContain("pass 5400 to put an agent back to the default");
    expect(soul).toContain(
      "Omit it on `agents_create` for the default, `agent`"
    );
  });

  it("name the platform in the adapter's words", () => {
    for (const soul of [
      adminSoul(OPTIONS, FOO.words),
      onboardingSoul(OPTIONS, FOO.words, FOO.onboarding)
    ]) {
      expect(soul).toContain("You are Dynamic Agents, a Bar app");
      expect(soul).toContain("a user in a Bar space");
    }
  });

  it("have onboarding link its gate's admin channel as the adapter writes one", () => {
    expect(
      onboardingSoul({ adminChannelId: "space-1" }, FOO.words, FOO.onboarding)
    ).toContain("There is one admin channel, [[space-1]];");
  });

  it("have onboarding say what it changes: what the adapter's tools do, or nothing", () => {
    const { tools: _tools, ...withoutTools } = FOO.onboarding;
    expect(onboardingSoul(OPTIONS, FOO.words, FOO.onboarding)).toContain(
      "Apart from `foo_refresh`, which refreshes the directory, you change nothing."
    );
    expect(onboardingSoul(OPTIONS, FOO.words, withoutTools)).toContain(
      "which agent name to mention. You change nothing."
    );
  });
});

describe("withAddition", () => {
  it("adds after the soul, under a heading of its own", () => {
    expect(withAddition("You are a test.", "  Be brief.\n")).toBe(
      "You are a test.\n\n## From the people who run this gate\n\nBe brief."
    );
  });

  it.each([undefined, "", " \n "])("adds nothing for %j", (addToSoul) => {
    expect(withAddition("You are a test.", addToSoul)).toBe("You are a test.");
  });
});
