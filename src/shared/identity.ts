import type { GateIdentity, RemoteIdentity } from "@dynamicagents/g2a-protocol";
import type { BuiltinAgent } from "@dynamicagents/gates-core";
import type { BuiltinsAdapter } from "./adapter.js";

/**
 * The identity the gate mints for a built-in tenant, and the one place its
 * format is written.
 *
 * agents-core names every object a task touches, the task host and the identity,
 * by the caller's *scope*, which composes the verified `iss` origin with this key
 * (`https://gate.example.com#admin`). The key is the grain of a built-in's instances,
 * since one gate signs for all of them: there is one admin, and onboarding has one
 * instance per direct-message channel, named by the channel because a cancel or an
 * answered question knows the channel and nothing about the person. An instance runs
 * its turns one at a time, so with one for everybody each person would wait for the
 * others' replies.
 *
 * **Changing a shape below re-keys that tenant**, in every deployed gate: its
 * conversations and memory start empty.
 *
 * `kind: "local"` is what separates a built-in's token from a remote agent's.
 * The mounted tenants accept nothing else (see `./worker.ts`), so a remote row
 * pointed at this gate's own endpoint cannot reach the admin's tools.
 */
export const BUILTIN_KIND = "local";

/**
 * Every built-in there is, as a gate declares those its adapter has. A display name
 * here is the one a built-in shows until it is given another: the registry stores
 * none for it.
 *
 * Onboarding's conversation is the whole direct message, whatever the gate's default
 * scope is. It keeps no memory, so under `thread` it would forget the person at each
 * new message.
 */
export const BUILTIN_AGENTS = [
  { name: "admin", displayName: "Agents Admin" },
  {
    name: "onboarding",
    displayName: "Onboarding Agent",
    contextScope: "channel"
  }
] as const satisfies readonly BuiltinAgent[];

export type BuiltinTenant = (typeof BUILTIN_AGENTS)[number]["name"];

/**
 * Whether an agent's name is a built-in's, which no registered agent may take: on
 * every gate, so that one whose adapter later gains that built-in has no agent in
 * its place.
 */
export function isBuiltinName(name: string): boolean {
  return BUILTIN_AGENTS.some((agent) => agent.name === name);
}

/** The name an agent shows: its own, or the one declared here for a built-in. */
export function shownName(agent: {
  name: string;
  displayName: string | null;
}): string | null {
  return (
    agent.displayName ??
    BUILTIN_AGENTS.find(({ name }) => name === agent.name)?.displayName ??
    null
  );
}

/**
 * The admin's instance key. A constant, because there is one admin: this exact
 * string is all that may be minted or accepted for it (see {@link isAdminKey}).
 */
const ADMIN_KEY = "admin";

export function adminIdentity(): RemoteIdentity {
  return {
    key: ADMIN_KEY,
    name: "admin",
    kind: BUILTIN_KIND
  };
}

/** What onboarding's keys start with. The rest is the direct-message channel's id. */
const ONBOARDING_PREFIX = "onboarding:";

export function onboardingIdentity(dmChannelId: string): RemoteIdentity {
  return {
    key: `${ONBOARDING_PREFIX}${dmChannelId}`,
    name: "onboarding",
    kind: BUILTIN_KIND
  };
}

/** What agents-core joins a scope's two halves on, and the only copy of it here. */
const SCOPE_SEPARATOR = "#";

/**
 * The key half of the scope agents-core serves an object under, so an object can
 * read back what it was minted for from the one thing it is sure of: its own name.
 *
 * agents-core composes that name as `{issuer}#{key}` and splits it at the **first**
 * `#`: an origin cannot contain one, so the first occurrence is the boundary
 * whatever the key holds. It states that rule where it composes a caller's scope
 * and exports no splitter for it, so it is spelled here, in the file that already
 * owns this format. It does not belong in `@dynamicagents/g2a-protocol`: the scope
 * is agents-core's composition, not anything the wire carries.
 *
 * A name with no separator is returned whole, leaving the shape checks below as
 * the single place a name is judged.
 */
export function callerKeyOf(scope: string): string {
  const at = scope.indexOf(SCOPE_SEPARATOR);
  return at === -1 ? scope : scope.slice(at + SCOPE_SEPARATOR.length);
}

/**
 * Whether a key is the admin's, by equality and not by shape.
 *
 * There is one admin instance, so there is one key that names it, and anything
 * else is somebody else. The `admin:registration` identity gates-core verifies a
 * card with is rejected here like any other string, which is the point of giving
 * that one a key of its own.
 */
export function isAdminKey(key: string | undefined): boolean {
  return key === ADMIN_KEY;
}

/**
 * Whether a key is onboarding's: its prefix, then a direct message's channel id. The
 * adapter judges the id, since only it knows how its platform writes one.
 */
export function isOnboardingKey(
  key: string | undefined,
  { onboarding }: Pick<BuiltinsAdapter, "onboarding">
): boolean {
  return (
    key !== undefined &&
    key.startsWith(ONBOARDING_PREFIX) &&
    onboarding?.isDirectMessage(key.slice(ONBOARDING_PREFIX.length)) === true
  );
}

/** Whether a verified identity is one the gate minted for `tenant`. */
export function isBuiltinIdentity(
  tenant: BuiltinTenant,
  identity: GateIdentity,
  adapter: Pick<BuiltinsAdapter, "onboarding">
): boolean {
  if (identity.kind !== BUILTIN_KIND) return false;
  return tenant === "admin"
    ? isAdminKey(identity.key)
    : isOnboardingKey(identity.key, adapter);
}
