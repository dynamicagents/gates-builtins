import { handleArtifactRoute } from "@dynamicagents/agents-core/artifacts";
import type { GateBuiltins } from "@dynamicagents/gates-core";
import { avatarStoreFor, isIconPath } from "./avatar-store.js";
import { installConfig, type BuiltinsConfig } from "./config.js";
import type { BuiltinsEnv } from "./env.js";
import {
  adminIdentity,
  BUILTIN_AGENTS,
  onboardingIdentity
} from "./identity.js";
import {
  builtinCallbackKey,
  builtinEndpoint,
  isAgentsRoute,
  mountBuiltins
} from "./worker.js";

/**
 * The built-ins, as gates-core hosts them: Agents Admin, and the onboarding
 * concierge where the adapter has one, each an agents-core tenant of the gate's own
 * Worker (`./worker.ts`). gates-core calls them as it calls a remote agent, with the
 * same token and the same push callback, only handed over in-process.
 *
 * This is what an adapter's own function, such as `slackBuiltins`, is made of: a gate
 * calls that one, and whoever writes an adapter calls this with their part of it.
 * Either is called once, at the top level of the Worker's entry module. Throws when
 * the adapter and the configuration disagree on whether there is an onboarding agent.
 */
export function createBuiltins<Env extends BuiltinsEnv = BuiltinsEnv>(
  config: BuiltinsConfig<Env>
): GateBuiltins<Env> {
  installConfig(config);
  const { onboarding } = config.adapter;
  const agentsWorker = mountBuiltins(config.adapter);

  return {
    agents: BUILTIN_AGENTS.filter(
      ({ name }) => name !== "onboarding" || onboarding
    ),

    /**
     * One admin, and one onboarding per direct-message channel. gates-core has
     * already confined the admin to the admin channel by the time it asks.
     */
    async identityFor(tenant, { channelId }) {
      if (tenant === "admin") return adminIdentity();
      if (tenant === "onboarding" && onboarding?.isDirectMessage(channelId)) {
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
}
