import { describe, expect, it } from "vitest";
import { slackBuiltinsAdapter } from "./adapter.js";

const { onboarding, refuseDisplayName, sanitize } = slackBuiltinsAdapter;

describe("what the Slack adapter says about the built-ins", () => {
  it("knows a direct message by its id, and nothing else as one", () => {
    expect(onboarding.isDirectMessage("D0123ABC")).toBe(true);
    for (const id of ["", "D", "C0123ABC", "G0123ABC", "U123", "D_1", "d123"]) {
      expect(onboarding.isDirectMessage(id), id).toBe(false);
    }
  });

  it("links a channel so that Slack shows its name", () => {
    expect(onboarding.linkChannel("C0123456789")).toBe("<#C0123456789>");
  });

  it("refuses a display name with a channel-wide mention, in either spelling", () => {
    for (const name of ["Ops <!channel> Bot", "Ops @here Bot", "@everyone"]) {
      expect(refuseDisplayName(name), name).toContain("channel-wide mention");
    }
    expect(refuseDisplayName("Ops Bot")).toBeNull();
  });

  it("judges a name as the gate will store it", () => {
    expect(sanitize("\u0000Ops\u0007 Bot")).toBe("Ops Bot");
  });
});
