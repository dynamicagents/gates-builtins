import { describe, expect, it } from "vitest";
import { adminSoul } from "./admin/soul.js";
import { onboardingSoul } from "./onboarding/soul.js";
import { withAddition } from "./soul.js";

describe("the souls", () => {
  it("name the platform as the adapter does", () => {
    for (const soul of [adminSoul("Bar"), onboardingSoul("Bar", "")]) {
      expect(soul).toContain("You are Dynamic Agents, a Bar app");
      expect(soul).toContain("interactions happen through Bar");
    }
  });

  it("have onboarding link the admin channel as it is given", () => {
    expect(onboardingSoul("Bar", "[[space-1]]")).toContain(
      "There is one admin channel, [[space-1]];"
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
