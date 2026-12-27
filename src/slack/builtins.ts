import { handleArtifactRoute } from "@dynamicagents/agents-core/artifacts";
import type { GateBuiltins } from "@dynamicagents/gates-core";
import { avatarStoreFor, isIconPath } from "./avatar-store.js";
import { installConfig, type SlackBuiltinsConfig } from "./config.js";
import type { SlackBuiltinsEnv } from "./env.js";
import {
  adminIdentity,
  BUILTIN_AGENTS,
  isDmChannel,
  onboardingIdentity
} from "./identity.js";
import {
  agentsWorker,
  builtinCallbackKey,
  builtinEndpoint,
  isAgentsRoute
} from "./worker.js";

/**
 * The built-ins, as gates-core hosts them: Agents Admin and the onboarding
 * concierge, both agents-core tenants of the gate's own Worker (`./worker.ts`).
 * gates-core calls them as it calls a remote agent, with the same token and the
 * same push callback, only handed over in-process.
 */
const builtins: GateBuiltins<SlackBuiltinsEnv> = {
  agents: BUILTIN_AGENTS,

  /**
   * One admin, and one onboarding per direct-message channel. gates-core has
   * already confined the admin to the admin channel by the time it asks.
   */
  async identityFor(tenant, { channelId }) {
    if (tenant === "admin") return adminIdentity();
    if (tenant === "onboarding" && isDmChannel(channelId)) {
      return onboardingIdentity(channelId);
    }
    return null;
  },

  endpoint: builtinEndpoint,

  transport: (env) => (input, init) =>
    agentsWorker(new Request(input, init), env),

  callbackKey: builtinCallbackKey,

  async routes(request, env) {
    const url = new URL(request.url);

    // Agent avatars, which only their Durable Object can read.
    if (request.method === "GET" && isIconPath(url.pathname)) {
      return avatarStoreFor(env).fetch(request);
    }

    // The built-ins' documents, under `/a/<kind>/<token>`: a signed link names
    // what it opens, so agents-core verifies it and reads the `ARTIFACTS`
    // namespace with no lookup. Null for any other path.
    const artifact = await handleArtifactRoute(request, env);
    if (artifact) return artifact;

    return isAgentsRoute(url) ? agentsWorker(request, env) : null;
  }
};

/**
 * The two agents a Slack gate comes with, for `createGate`'s `builtins`: Agents
 * Admin, in the admin channel, and onboarding, in every direct message.
 *
 * Call it once, at the top level of the Worker's entry module, and export this
 * module's Durable Object classes from there too. Every Durable Object loads that
 * module, and the built-ins read what they are configured with from inside theirs.
 *
 * `options` is the same object `createGate` is given, because the built-ins tell
 * people the gate's address, its admin channel and its defaults.
 */
export function slackBuiltins<Env extends SlackBuiltinsEnv = SlackBuiltinsEnv>(
  config: SlackBuiltinsConfig
): GateBuiltins<Env> {
  installConfig(config);
  return builtins;
}
