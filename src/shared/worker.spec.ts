import { describe, expect, it } from "vitest";
import { gateWorker, testEnv } from "../../test/helpers/env.js";
import { OPTIONS } from "../../test/helpers/gate.js";
import {
  AGENTS_JWKS_PATH,
  AGENTS_RPC_PATH,
  builtinCallbackKey
} from "./worker.js";

interface Jwks {
  keys: { kid: string; d?: string }[];
}

function visit(path: string, init?: RequestInit): Promise<Response> {
  return gateWorker.fetch(`${OPTIONS.publicOrigin}${path}`, init);
}

describe("the built-ins' endpoint", () => {
  it("publishes the key callbacks are verified against, not the gate's own", async () => {
    const { jku, kid, jwk } = builtinCallbackKey(testEnv, OPTIONS.publicOrigin);
    expect(jku).toBe(`${OPTIONS.publicOrigin}${AGENTS_JWKS_PATH}`);
    expect(kid).toBe(jwk.kid);
    expect(jwk.d).toBeUndefined();

    const res = await visit(AGENTS_JWKS_PATH);
    expect(res.status).toBe(200);
    const { keys } = (await res.json()) as Jwks;
    expect(keys).toHaveLength(1);
    expect(keys[0].kid).toBe(kid);
    expect(keys[0].d).toBeUndefined();

    const own = (await (await visit("/.well-known/jwks.json")).json()) as Jwks;
    expect(own.keys.map((key) => key.kid)).not.toContain(kid);
  });

  it("refuses a signing key with no id, which nothing could verify by", () => {
    const { kid: _kid, ...anonymous } = JSON.parse(testEnv.A2A_SIGNING_KEY);
    expect(() =>
      builtinCallbackKey(
        { A2A_SIGNING_KEY: JSON.stringify(anonymous) },
        OPTIONS.publicOrigin
      )
    ).toThrow(/must include a `kid`/);
  });

  it("serves a signed card that names both agents and no deployment", async () => {
    const res = await visit("/.well-known/agent-card.json");
    expect(res.status).toBe(200);
    const card = (await res.json()) as {
      name: string;
      description: string;
      signatures: unknown[];
    };
    expect(card.name).toBe("Dynamic Agents gate");
    expect(card.description).toContain("`admin`");
    expect(card.description).toContain("`onboarding`");
    expect(card.signatures.length).toBeGreaterThan(0);
  });

  it("refuses a call that carries no gate token", async () => {
    const res = await visit(AGENTS_RPC_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage" })
    });
    expect(res.status).toBe(401);
    await res.body?.cancel();
  });
});
