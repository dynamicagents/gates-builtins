import {
  env as ambientEnv,
  exports as ambientExports
} from "cloudflare:workers";
import { vi } from "vitest";
import type { SlackEnv } from "@dynamicagents/gates-adapters/slack";
import { eventually } from "../../shared/testing/eventually.js";
import { slackBuiltinsAdapter } from "../adapter.js";

// The ambient types are the deploying gate's, which a published package cannot
// name, so the two things read here are narrowed by hand.
const env = ambientEnv as unknown as Pick<
  SlackEnv,
  "MESSAGE_WORKFLOW" | "SLACK_SIGNING_SECRET"
>;
const worker = (ambientExports as unknown as { default: Fetcher }).default;

/**
 * The local Artifacts simulator's git remote, where a built-in pushes each version
 * of a document it writes.
 */
const ARTIFACTS_SIMULATOR_HOST = "127.0.0.1";

/** The app's own user id in the stubbed workspace. */
const BOT_USER_ID = "UBOT";

/** A message the gate posted to Slack. */
export interface SlackPost {
  channel: string;
  text: string;
  threadTs: string | null;
}

export interface SlackStub {
  /** Every message posted so far, oldest first. */
  readonly posts: readonly SlackPost[];
  /**
   * Write `text` to the gate as a person would, and return once it has handed the
   * message to its agents. In a channel it mentions the app, which is what wakes
   * the admin there; a `D…` channel is a direct message, onboarding's. The reply
   * comes later: wait for it in {@link posts} with `eventually`.
   */
  say(channel: string, text: string): Promise<void>;
}

/**
 * Stand in for Slack: a signed event in, through the gate's own `fetch`, and what
 * the gate posts back out.
 *
 * It stubs the global `fetch`, so nothing in the spec reaches the network. A
 * request to `origin`, the gate's own address, goes back to this Worker, as it does
 * once deployed: the built-ins fetch the gate's keys there and report to it. One to
 * Slack's Web API is answered, and any other fails, naming itself. Call it in
 * `beforeEach`, and `vi.unstubAllGlobals()` in `afterEach`.
 *
 * `origin` and `teamId` are what the gate is configured with.
 */
export function stubSlack({
  origin,
  teamId
}: {
  origin: string;
  teamId: string;
}): SlackStub {
  const posts: SlackPost[] = [];
  const realFetch = globalThis.fetch;
  let sent = 0;

  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      if (url.origin === origin) return worker.fetch(request);
      if (url.hostname === ARTIFACTS_SIMULATOR_HOST) return realFetch(request);
      if (url.hostname !== "slack.com") {
        throw new Error(`stubSlack: unexpected request to ${request.url}`);
      }
      const form = new URLSearchParams(await request.text());
      if (url.pathname.endsWith("/chat.postMessage")) {
        posts.push({
          channel: form.get("channel") ?? "",
          text: form.get("text") ?? "",
          threadTs: form.get("thread_ts")
        });
      }
      return Response.json({
        ok: true,
        ts: `1800.${String(++sent).padStart(6, "0")}`,
        user_id: BOT_USER_ID,
        team_id: teamId
      });
    }
  );

  return {
    posts,
    async say(channel, text) {
      const ts = `1700.${String(++sent).padStart(6, "0")}`;
      const direct = slackBuiltinsAdapter.onboarding.isDirectMessage(channel);
      const body = JSON.stringify({
        type: "event_callback",
        event_id: `Ev${crypto.randomUUID()}`,
        team_id: teamId,
        event: {
          type: direct ? "message" : "app_mention",
          ...(direct ? { channel_type: "im" } : {}),
          channel,
          user: "U1",
          text: direct ? text : `<@${BOT_USER_ID}> ${text}`,
          ts,
          event_ts: ts
        }
      });
      // Imported here and not at the top: `cloudflare:test` loads the gate's entry
      // module, which imports this kit for its scripted classes, and in that
      // cycle whichever came second would be read before it had run.
      const { introspectWorkflow } = await import("cloudflare:test");
      const runs = await introspectWorkflow(env.MESSAGE_WORKFLOW);
      try {
        const response = await worker.fetch(`${origin}/slack/events`, {
          method: "POST",
          headers: await signedHeaders(body),
          body
        });
        if (!response.ok) {
          throw new Error(
            `stubSlack: the gate answered ${response.status} to a message: ` +
              (await response.text())
          );
        }
        await eventually(async () => (await runs.get()).length > 0);
        const [run] = await runs.get();
        await run.waitForStatus("complete");
      } finally {
        await runs.dispose();
      }
    }
  };
}

/** The headers Slack signs a request with, by the gate's own signing secret. */
async function signedHeaders(body: string): Promise<Record<string, string>> {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.SLACK_SIGNING_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`v0:${timestamp}:${body}`)
  );
  const hex = [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return {
    "content-type": "application/json",
    "x-slack-request-timestamp": timestamp,
    "x-slack-signature": `v0=${hex}`
  };
}
