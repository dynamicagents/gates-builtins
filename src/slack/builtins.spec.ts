import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerHumanPrompt } from "@dynamicagents/gates-core/hitl";
import {
  gateBuiltins,
  registrySql,
  useStorageReset
} from "@dynamicagents/gates-core/testing";
import { gateWorker, testEnv } from "../../test/helpers/env.js";
import { BUILTINS, OPTIONS, TEAM_ID } from "../../test/helpers/gate.js";
import { adminSoul } from "../shared/admin/soul.js";
import { FILE_TOOLS_LINE } from "../shared/onboarding/agent.js";
import { onboardingSoul } from "../shared/onboarding/soul.js";
import { slackBuiltinsAdapter } from "./adapter.js";
import {
  SCRIPTED_REPLY,
  eventually,
  modelOffers,
  stubSlack,
  useScriptedModels,
  type SlackStub
} from "./testing/index.js";

/**
 * A Slack gate's built-in agents, end to end: a signed Slack event to the host Worker, through
 * the gate, to the agent, and its reply back out to Slack. Only the model is
 * scripted. The gate's own behaviour is gates-core's and gates-adapters' to test;
 * here is that the built-ins work inside it.
 */

const { adminChannelId, publicOrigin } = OPTIONS;
const { platform } = slackBuiltinsAdapter;

useStorageReset();
useScriptedModels();

let slack: SlackStub;
beforeEach(() => {
  slack = stubSlack({ origin: publicOrigin, teamId: TEAM_ID });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the built-in agents", () => {
  it("answers in the admin channel as the admin, and in a DM as onboarding", async () => {
    await slack.say(adminChannelId, "hello");
    await eventually(() => slack.posts.length === 1);
    expect(slack.posts[0]).toMatchObject({
      channel: adminChannelId,
      text: SCRIPTED_REPLY
    });

    await slack.say("D0PERSON", "hey there");
    await eventually(() => slack.posts.length === 2);
    expect(slack.posts[1]).toMatchObject({
      channel: "D0PERSON",
      text: SCRIPTED_REPLY
    });

    const heading = "## From the people who run this gate";
    const offered = (agent: string) =>
      modelOffers().find((offer) => offer.agent === agent)!;
    // Each soul is the system prompt, with what its own gate says and what its
    // people added to it, and only to it.
    expect(offered("admin").system).toContain(
      `${adminSoul(platform)}\n\n${heading}\n\n${BUILTINS.admin.addToSoul}`
    );
    expect(offered("onboarding").system).toContain(onboardingSoul(platform));
    expect(offered("onboarding").system).not.toContain(heading);
    const { tools } = offered("admin");
    // Every `definition_*` tool agents-core offers, less the ones that change it:
    // a tool it adds or renames lands here.
    expect(tools.filter((name) => name.startsWith("definition_"))).toEqual([
      "definition_read"
    ]);
    // `set_context` writes its memory, the one block of a prompt marked writable.
    expect(tools).toEqual(
      expect.arrayContaining(["artifact_create", "set_context"])
    );
    expect(offered("admin").system).toContain("[writable]");
    expect(offered("onboarding").system).not.toContain("[writable]");
    // All of onboarding's: no memory, no files, no documents.
    expect([...offered("onboarding").tools].sort()).toEqual([
      "ask_user",
      "directory_read",
      "search_history"
    ]);
    // Nor is it told it has files. The admin's prompt, which keeps the line, fails
    // here once Think words it otherwise.
    expect(offered("admin").system).toContain(FILE_TOOLS_LINE);
    expect(offered("onboarding").system).not.toContain(FILE_TOOLS_LINE);
    expect(offered("onboarding").system).toContain("Do not claim access");
  }, 30_000);

  it("keeps one conversation per DM, whatever the gate's default scope", async () => {
    expect(OPTIONS.defaultContextScope).toBe("thread");
    const search = 'tool:search_history {"query":"apricot"}';

    await slack.say("D0PERSON", "I run the apricot team");
    await eventually(() => slack.posts.length === 1);
    await slack.say("D0PERSON", search);
    await eventually(() => slack.posts.length === 2);
    expect(slack.posts[1].text).toContain("I run the apricot team");

    await slack.say("D0OTHER", search);
    await eventually(() => slack.posts.length === 3);
    expect(slack.posts[2]).toMatchObject({ channel: "D0OTHER" });
    expect(slack.posts[2].text).not.toContain("I run");
  }, 30_000);

  it("runs no tool in a DM that onboarding is not offered", async () => {
    await slack.say(
      "D0PERSON",
      'tool:artifact_create {"title":"Plan","content":"the plan body"}'
    );
    await eventually(() => slack.posts.length === 1);
    expect(slack.posts[0].text).not.toContain("/a/document/");
  }, 30_000);

  it("runs the admin's tools against the registry", async () => {
    await slack.say(adminChannelId, "tool:agents_read");
    await eventually(() => slack.posts.length === 1);
    expect(slack.posts[0].text).toContain('"name":"onboarding"');
  }, 30_000);

  it("makes the admin an avatar on the gate's own model, and serves it", async () => {
    const png = "\x89PNG\r\n\x1a\n";
    const run = vi.spyOn(testEnv.AI, "run");
    run.mockImplementation((async () => ({ image: btoa(png) })) as never);

    await slack.say(
      adminChannelId,
      'tool:self_set_avatar {"instructions":"a teal owl"}'
    );
    await eventually(() => slack.posts.length === 1);
    const { id, input } = BUILTINS.admin.avatarModel;
    expect(run).toHaveBeenCalledExactlyOnceWith(
      id,
      { ...input, prompt: expect.stringContaining("a teal owl") },
      expect.anything()
    );

    const [iconUrl] =
      /https:\/\/gate\.test\/icons\/admin\/\w+\.png/.exec(
        slack.posts[0].text
      ) ?? [];
    expect(iconUrl).toBeDefined();
    const res = await gateWorker.fetch(iconUrl!);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect((await res.arrayBuffer()).byteLength).toBe(png.length);
  }, 30_000);

  it("runs onboarding's tools for whoever writes to it", async () => {
    await slack.say("D0PERSON", "tool:directory_read");
    await eventually(() => slack.posts.length === 1);
    expect(slack.posts[0]).toMatchObject({ channel: "D0PERSON" });
    expect(slack.posts[0].text).toContain('"name":"admin"');
  }, 30_000);

  it("tells the model what was wrong with a tool's arguments", async () => {
    await slack.say(
      adminChannelId,
      'tool:agents_update {"name":"analytics","taskDeadlineSeconds":0}'
    );
    await eventually(() => slack.posts.length === 1);
    expect(slack.posts[0].text).toContain(
      "Too small: expected number to be >0"
    );
  }, 30_000);

  it("serves a document a built-in wrote at the link it was given", async () => {
    await slack.say(
      adminChannelId,
      'tool:artifact_create {"title":"Plan","content":"the plan body"}'
    );
    await eventually(() => slack.posts.length === 1);
    const link = /https:\/\/gate\.test\/a\/document\/[\w.-]+/.exec(
      slack.posts[0].text
    )?.[0];
    expect(link, slack.posts[0].text).toBeDefined();

    // Through the Worker's own fetch, as anyone holding the link reaches it.
    const res = await fetch(link!, { headers: { accept: "text/markdown" } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("the plan body");
  }, 30_000);

  it("carries on once a person has answered its question", async () => {
    await slack.say(adminChannelId, "ask:Proceed?");
    let requestId: string | undefined;
    await eventually(async () => {
      const [form] = await registrySql<{ request_id: string }>(
        "SELECT request_id FROM da_hitl_forms WHERE prompt_message_id IS NOT NULL"
      );
      requestId = form?.request_id;
      return requestId !== undefined;
    });

    const outcome = await answerHumanPrompt(requestId!, {
      author: { id: "U_SOMEONE", displayName: "Someone" },
      answers: { q1: { optionIds: ["q1.o1"] } }
    });
    expect(outcome.kind).toBe("answered");
    await eventually(async () => {
      const [task] = await registrySql<{ status: string }>(
        "SELECT status FROM da_agent_tasks"
      );
      return task.status === "completed";
    });
  }, 30_000);

  it("tells the thread when a turn fails", async () => {
    await slack.say(adminChannelId, "boom");
    // The step fails, the workflow retries it once, then the task fails with the
    // built-ins' own words for it.
    await eventually(() => slack.posts.length === 1, 40_000);
    expect(slack.posts[0].text).toContain("couldn't finish that request");
  }, 60_000);
});

describe("what gates-core asks of them", () => {
  it("is an onboarding for each DM, and none anywhere else", async () => {
    const identity = (tenant: string, channelId: string) =>
      gateBuiltins().identityFor(tenant, { channelId });
    expect(await identity("admin", adminChannelId)).toMatchObject({
      key: "admin",
      kind: "local"
    });
    expect(await identity("onboarding", "D123")).toMatchObject({
      key: "onboarding:D123",
      kind: "local"
    });
    expect(await identity("onboarding", "C123")).toBeNull();
    expect(await identity("analytics", "C123")).toBeNull();
  });

  it("is to leave every other path to the gate", async () => {
    const request = new Request(`${publicOrigin}/slack/events`, {
      method: "POST"
    });
    expect(await gateBuiltins().routes(request, testEnv)).toBeNull();
  });
});
