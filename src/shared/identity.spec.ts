import { describe, it, expect } from "vitest";
import { FOO, FOO_ADMIN_ONLY } from "../../test/helpers/foo.js";
import {
  adminIdentity,
  callerKeyOf,
  isAdminKey,
  isBuiltinIdentity,
  onboardingChannelOf,
  onboardingIdentity
} from "./identity.js";

// The identity the gate mints for a built-in is what agents-core names the tenant's
// objects by, and `isBuiltinIdentity` is what keeps a remote agent's token, valid
// and signed by this same gate, out of the built-in tenants.

describe("the built-in identities", () => {
  it("names the admin outright and onboarding by its DM channel", () => {
    expect(adminIdentity()).toEqual({
      key: "admin",
      name: "admin",
      kind: "local"
    });
    expect(onboardingIdentity("private-123")).toEqual({
      key: "onboarding:private-123",
      name: "onboarding",
      kind: "local"
    });
  });

  it("reads each key back, and nothing else", () => {
    expect(isAdminKey("admin")).toBe(true);
    expect(onboardingChannelOf("onboarding:private-123", FOO)).toBe(
      "private-123"
    );

    // By equality, not by shape: gates-core verifies a card as
    // `admin:registration`, and that is not the admin.
    for (const key of [
      undefined,
      "",
      "admin:",
      "admin:0",
      "admin:registration",
      "admin:0:admin",
      "remote:admin",
      "onboarding:private-123"
    ]) {
      expect(isAdminKey(key)).toBe(false);
    }
    for (const key of [
      undefined,
      "onboarding:",
      "onboarding:space-123",
      "onboarding:private-",
      "onboarding:onboarding:private-123",
      "remote:private-123",
      "private-123",
      // Slack's, which is nobody's on this adapter.
      "onboarding:D123",
      "admin"
    ]) {
      expect(onboardingChannelOf(key, FOO)).toBeNull();
    }
    // A gate with no onboarding agent has no key of its.
    expect(
      onboardingChannelOf("onboarding:private-123", FOO_ADMIN_ONLY)
    ).toBeNull();
  });

  it("reads the key out of the scope agents-core serves an object under", () => {
    expect(callerKeyOf("https://gw.example.com#admin")).toBe("admin");
    expect(callerKeyOf("https://gw.example.com#onboarding:private-123")).toBe(
      "onboarding:private-123"
    );

    // The first `#` is the boundary: an origin cannot hold one, so a key that
    // does still comes back whole.
    expect(callerKeyOf("https://gw.example.com#remote:a#b")).toBe("remote:a#b");

    // Composed and read back is the identity, which is what makes an
    // object's own name judgeable at all.
    expect(isAdminKey(callerKeyOf("https://gw.test#admin"))).toBe(true);

    // No separator: returned whole, so the shape checks stay the only judge.
    expect(callerKeyOf("admin")).toBe("admin");
    expect(callerKeyOf("")).toBe("");
  });
});

describe("isBuiltinIdentity", () => {
  it("accepts the identity minted for that tenant", () => {
    expect(isBuiltinIdentity("admin", adminIdentity(), FOO)).toBe(true);
    expect(
      isBuiltinIdentity("onboarding", onboardingIdentity("private-9"), FOO)
    ).toBe(true);
  });

  it("refuses a remote agent's identity, even one keyed like a built-in", () => {
    // What a remote row registered against this origin with tenant `admin`
    // would carry: a real gate token, but `kind: "remote"`.
    expect(
      isBuiltinIdentity("admin", { ...adminIdentity(), kind: "remote" }, FOO)
    ).toBe(false);
    expect(
      isBuiltinIdentity(
        "admin",
        {
          key: "remote:evil",
          name: "evil",
          kind: "remote"
        },
        FOO
      )
    ).toBe(false);
  });

  it("refuses one tenant's identity on the other", () => {
    expect(isBuiltinIdentity("onboarding", adminIdentity(), FOO)).toBe(false);
    expect(
      isBuiltinIdentity("admin", onboardingIdentity("private-9"), FOO)
    ).toBe(false);
  });

  it("refuses the key the card verifier signs with", () => {
    // gates-core's `verifyAgent` mints `admin:registration` to read a candidate agent's
    // card. It is deliberately not the admin's key, so even if such a token were
    // somehow aimed at this gate's own tenants it would stop here.
    expect(
      isBuiltinIdentity(
        "admin",
        {
          key: "admin:registration",
          name: "admin",
          kind: "admin"
        },
        FOO
      )
    ).toBe(false);
    expect(
      isBuiltinIdentity(
        "admin",
        {
          key: "admin:registration",
          name: "admin",
          kind: "local"
        },
        FOO
      )
    ).toBe(false);
  });

  it("refuses a missing or malformed key, and a missing kind", () => {
    expect(isBuiltinIdentity("admin", { kind: "local" }, FOO)).toBe(false);
    expect(
      isBuiltinIdentity("admin", { kind: "local", key: "admin:" }, FOO)
    ).toBe(false);
    expect(isBuiltinIdentity("admin", { key: "admin" }, FOO)).toBe(false);
    expect(isBuiltinIdentity("admin", {}, FOO)).toBe(false);
  });
});
