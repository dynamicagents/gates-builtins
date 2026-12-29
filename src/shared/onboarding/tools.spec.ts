import { describe, it, expect } from "vitest";
import { directoryRead } from "./tools.js";
import {
  attachAgentChannel,
  registerAgent,
  updateAgent
} from "@dynamicagents/gates-core/agents";
import { useStorageReset } from "@dynamicagents/gates-core/testing";

useStorageReset();

describe("directory_read", () => {
  it("shows every enabled agent to any caller", async () => {
    await registerAgent({
      name: "onb-mine-agent",
      kind: "remote",
      a2aEndpoint: "https://example.com/onb-mine",
      tenantId: "main",
      notifyOn: "mention"
    });
    await registerAgent({
      name: "onb-other-agent",
      kind: "remote",
      a2aEndpoint: "https://example.com/onb-other",
      tenantId: "main",
      notifyOn: "mention"
    });

    await attachAgentChannel({
      agentName: "onb-mine-agent",
      channelId: "space-1"
    });

    // A plain member (admins nothing) still sees the whole directory.
    const res = await directoryRead();
    const names = res.agents.map((a) => a.name);

    // Built-in concierge/admin are always reachable.
    expect(names).toContain("admin");
    expect(names).toContain("onboarding");
    // Custom agent names are routing info, not secrets.
    expect(names).toContain("onb-mine-agent");
    expect(names).toContain("onb-other-agent");
    // Each with the channels it is in, and no other's.
    const channelsOf = (name: string) =>
      res.agents.find((a) => a.name === name)?.channels;
    expect(channelsOf("onb-mine-agent")).toEqual(["space-1"]);
    expect(channelsOf("onb-other-agent")).toEqual([]);
    // A built-in nobody has named is shown under the name the gate declares.
    expect(res.agents.find((a) => a.name === "onboarding")?.displayName).toBe(
      "Onboarding Agent"
    );
  });

  it("hides disabled agents", async () => {
    await registerAgent({
      name: "onb-disabled-agent",
      kind: "remote",
      a2aEndpoint: "https://example.com/onb-disabled",
      tenantId: "main",
      notifyOn: "mention"
    });
    await updateAgent("onb-disabled-agent", { enabled: false });

    const res = await directoryRead();
    expect(res.agents.map((a) => a.name)).not.toContain("onb-disabled-agent");
  });
});
