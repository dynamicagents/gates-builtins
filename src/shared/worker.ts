import type { AgentManifest, TaskAgent } from "@dynamicagents/agents-core/a2a";
import {
  createA2AWorker,
  defineAgent,
  type MountedAgent
} from "@dynamicagents/agents-core/worker";
import { endpointUrl } from "@dynamicagents/g2a-protocol";
import type { GateBuiltins } from "@dynamicagents/gates-core";
import type { BuiltinsAdapter } from "./adapter.js";
import { manifest as adminManifest } from "./admin/manifest.js";
import { builtinsConfig } from "./config.js";
import type { BuiltinsEnv } from "./env.js";
import { isBuiltinIdentity, type BuiltinTenant } from "./identity.js";
import { manifest as onboardingManifest } from "./onboarding/manifest.js";

/**
 * Where the built-ins answer, on the gate's own origin.
 *
 * Under `/agents/` rather than agents-core's defaults, because a gate has taken
 * both: `/.well-known/jwks.json` is its own token key, and `/a2a/…` is where agents
 * call back.
 */
export const AGENTS_RPC_PATH = "/agents/a2a";
export const AGENTS_JWKS_PATH = "/agents/jwks.json";

/** The well-known path of the stub card. */
const AGENT_CARD_PATH = "/.well-known/agent-card.json";

/** The built-ins' endpoint, which is also the `aud` the gate mints for them. */
export function builtinEndpoint(issuer: string): string {
  return endpointUrl(issuer, AGENTS_RPC_PATH);
}

/** The key gates-core verifies a built-in's callback against. */
type CallbackKey = ReturnType<GateBuiltins["callbackKey"]>;

/**
 * The public half of the built-ins' signing key, and where it is published: read
 * straight off the secret rather than fetched from the gate's own `jku`.
 */
export function builtinCallbackKey(
  env: Pick<BuiltinsEnv, "A2A_SIGNING_KEY">,
  origin: string
): CallbackKey {
  const { d: _d, ...jwk } = JSON.parse(
    env.A2A_SIGNING_KEY
  ) as CallbackKey["jwk"];
  if (!jwk.kid) throw new Error("A2A_SIGNING_KEY must include a `kid`");
  return { jku: endpointUrl(origin, AGENTS_JWKS_PATH), kid: jwk.kid, jwk };
}

/**
 * The stub card served at `/.well-known/agent-card.json`. It describes the
 * deployment, not an agent, so it names every tenant for a human reading it.
 */
const hostManifest = (tenants: readonly string[]): AgentManifest => ({
  name: "Dynamic Agents gate",
  description:
    "The Dynamic Agents gate's built-in agents. Call GetExtendedAgentCard " +
    `with a tenant id for an agent's own card. Tenants: ${tenants.join(", ")}. ` +
    "They accept tokens minted by this gate for them, and no other.",
  version: "1.0.0",
  capabilities: { streaming: false, pushNotifications: true, extensions: [] },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/plain"],
  skills: []
});

/**
 * Mount a built-in, refusing any caller the gate did not mint for it.
 *
 * agents-core already refuses a token another gate signed, or one minted for
 * another tenant. What it cannot know is that *this* gate also mints for remote
 * agents, and a remote row registered against this origin, with tenant `admin`,
 * would carry a valid token here. Its identity says `kind: "remote"`, so this is
 * where it stops.
 *
 * Reading `caller.identity` is right even though agents-core does not route by it:
 * the question here is what *this* gate minted the token for, and the claim is
 * the only thing that records that. `caller.issuer` has already been verified to
 * be this origin, so the claim is this gate's own writing.
 */
function builtin<TAgent extends TaskAgent & Rpc.DurableObjectBranded>(
  adapter: BuiltinsAdapter,
  tenant: BuiltinTenant,
  manifest: AgentManifest,
  agent: (env: BuiltinsEnv) => DurableObjectNamespace<TAgent>
): MountedAgent<BuiltinsEnv> {
  const mounted = defineAgent<BuiltinsEnv, TAgent>({
    tenant,
    manifest,
    agent
  });
  return {
    ...mounted,
    resolveAgent(env, caller) {
      if (!isBuiltinIdentity(tenant, caller.identity, adapter)) {
        throw new Error(
          `the ${tenant} tenant accepts only the gate's own ${tenant} identity`
        );
      }
      return mounted.resolveAgent(env, caller);
    }
  };
}

/** Onboarding's task hosts, which only a gate that has the agent binds. */
function onboardingHosts(env: BuiltinsEnv) {
  if (!env.OnboardingHost) {
    throw new Error(
      "OnboardingHost is not bound: this gate's adapter has an onboarding agent"
    );
  }
  return env.OnboardingHost;
}

/**
 * The A2A endpoint of the built-ins this adapter has: agents-core's edge, with its JWT
 * and tenant checks, mounted on the gate's Worker. The gate calls it in-process; the
 * task hosts call back over HTTP to `/a2a/notifications` like any remote agent.
 */
export function mountBuiltins(adapter: BuiltinsAdapter) {
  const agents = [
    builtin(adapter, "admin", adminManifest, (env) => env.AdminHost)
  ];
  const tenants = ["`admin` (the agent registry)"];
  if (adapter.onboarding) {
    agents.push(
      builtin(adapter, "onboarding", onboardingManifest, onboardingHosts)
    );
    tenants.push("`onboarding` (the direct-message concierge)");
  }
  return createA2AWorker<BuiltinsEnv>({
    manifest: hostManifest(tenants),
    agents,
    rpcPath: AGENTS_RPC_PATH,
    jwksPath: AGENTS_JWKS_PATH,
    // A built-in takes tokens from the gate it is part of and from no other, so the
    // list agents-core reads from `GATE_ORIGINS` is the gate's one address.
    secrets: (env) => ({
      signingKey: env.A2A_SIGNING_KEY,
      gateOrigins: JSON.stringify([builtinsConfig().options.publicOrigin])
    })
  });
}

/**
 * Whether a request is for the built-ins' endpoint. Exact paths only: agents-core
 * matches its card by suffix, and a suffix match here would answer under any
 * prefix, `/icons/…/.well-known/agent-card.json` included.
 */
export function isAgentsRoute(url: URL): boolean {
  return (
    url.pathname === AGENTS_RPC_PATH ||
    url.pathname === AGENTS_JWKS_PATH ||
    url.pathname === AGENT_CARD_PATH
  );
}
