import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  CONTEXT_SCOPES,
  type ContextScope,
  type GateOptions
} from "@dynamicagents/gates-core";
import {
  AgentCardVerificationError,
  approveAgentDomain,
  attachAgentChannel,
  detachAgentChannel,
  getAgent,
  getAllowedRemoteAgentDomains,
  InvalidEndpointError,
  isAdminChannel,
  listAgents,
  registerAgent,
  unregisterAgent,
  updateAgent,
  type verifyAgent,
  withdrawAgentDomain,
  type AgentRow,
  type CardSigningPin,
  type NotifyOn,
  type VerifiedAgentCard
} from "@dynamicagents/gates-core/agents";
import type { BuiltinsAdapter } from "../adapter.js";
import { duration } from "../duration.js";
import { isBuiltinName, shownName } from "../identity.js";
import { withChannels } from "../registry.js";
import { avatarPrompt } from "./avatar.js";

/**
 * Admin tools: registry CRUD on the gate's registry. One flat, single-purpose tool
 * per action, grouped by domain prefix: `agents_*` (read/create/update/delete, allow/revoke
 * a channel, regenerate an avatar, re-pin a key, and the `agents_domains_*`
 * allowlist) and `self_*` (the admin's own avatar + display name). No
 * discriminated `operation`: each tool takes a flat schema the model can emit
 * reliably.
 *
 * **The channel is the permission.** Whoever can post in the admin channel may
 * use every tool here, so nothing checks *who* is asking, and nothing checks
 * *where* either, because there is one admin instance and the only channel it
 * is ever dispatched from is that one. Three independent checks keep it that
 * way, none of them here: the router wakes the admin only in the admin channel,
 * dispatch mints its identity only for that channel, and the mounted tenant
 * accepts no other identity. Adding a scope check here would be a fourth copy of
 * a question already answered before a tool can run.
 *
 * Tool *logic* is split from the AI-SDK wiring so it unit-tests without an LLM.
 */
export interface AdminToolDeps {
  /** How the gate's adapter names its platform, judges a name and tells a DM. */
  adapter: BuiltinsAdapter;
  /** What the tools read of the gate's options: its address and its two defaults. */
  options: Pick<
    GateOptions,
    "publicOrigin" | "defaultTaskDeadlineSeconds" | "defaultContextScope"
  >;
  /** gates-core's `verifyAgent`. Injected so the handlers are testable offline. */
  verifyEndpoint: typeof verifyAgent;
  /**
   * Generate an avatar and store it as `name`'s: `"admin"`, or a custom agent's
   * name. Returns its path on the gate. Injected for the same reason.
   */
  makeAvatar(name: string, prompt: string): Promise<string>;
}

type ToolResult = Record<string, unknown>;

/** Agent rows for the model: small, with each one's channels. */
async function presentAll(agents: AgentRow[]): Promise<ToolResult[]> {
  return (await withChannels(agents)).map((a) => ({
    name: a.name,
    kind: a.kind,
    displayName: shownName(a),
    iconUrl: a.iconUrl,
    enabled: a.enabled,
    notifyOn: a.notifyOn,
    taskDeadlineSeconds: a.taskDeadlineSeconds,
    contextScope: a.contextScope,
    a2aEndpoint: a.a2aEndpoint,
    tenantId: a.tenantId,
    channels: a.channels
  }));
}

async function present(agent: AgentRow): Promise<ToolResult> {
  return (await presentAll([agent]))[0];
}

/**
 * Reject a display name the adapter refuses, such as one with a channel-wide mention.
 * gates-core makes every name it stores safe, which is what covers the names cards
 * give. Here a person picked the name, and refusing beats silently storing one that
 * reads differently than they asked for.
 */
function ensureUsableName(
  { adapter }: AdminToolDeps,
  displayName?: string
): ToolResult | null {
  const error =
    displayName === undefined ? null : adapter.refuseDisplayName(displayName);
  return error === null ? null : { error };
}

/** What an agent was pinned to when it was registered, if it was. */
function pinOf(a: AgentRow): CardSigningPin | undefined {
  return a.cardSigningJku && a.cardSigningKid
    ? { cardSigningJku: a.cardSigningJku, cardSigningKid: a.cardSigningKid }
    : undefined;
}

/**
 * Why an endpoint could not be verified. One reason is a card signed by another
 * key than the pinned one, whose remedy is a tool the model has to be told of.
 */
function verificationFailed(err: unknown): { error: string } {
  const remedy =
    err instanceof AgentCardVerificationError
      ? ". If a registered agent's operator changed its signing key on purpose, " +
        "agents_repin pins the new one without unregistering the agent."
      : "";
  return {
    error: `Endpoint verification failed: ${(err as Error).message}${remedy}`
  };
}

/** Resolve a write target: must exist and be a custom agent. */
async function requireWritableAgent(
  name: string
): Promise<AgentRow | { error: string }> {
  const a = await getAgent(name);
  if (!a) {
    return { error: `No agent "${name}".` };
  }
  if (a.kind !== "remote") {
    return { error: `"${name}" is a built-in agent and cannot be modified.` };
  }
  return a;
}

// ---------------------------------------------------------------------------
// Pure handlers (exported for tests), which return JSON-serializable results.
// ---------------------------------------------------------------------------

export async function agentsRead(args: { name?: string }): Promise<ToolResult> {
  const one = args.name ? await getAgent(args.name) : null;
  const agents = args.name ? (one ? [one] : []) : await listAgents();
  return { agents: await presentAll(agents) };
}

export type AgentsCreateArgs = {
  name: string;
  displayName?: string;
  a2aEndpoint: string;
  tenantId: string;
  notifyOn: NotifyOn;
  taskDeadlineSeconds?: number;
  contextScope?: ContextScope;
};

export async function agentsCreate(
  deps: AdminToolDeps,
  args: AgentsCreateArgs
): Promise<ToolResult> {
  const rejected = ensureUsableName(deps, args.displayName);
  if (rejected) return rejected;

  if (isBuiltinName(args.name))
    return { error: `"${args.name}" is a reserved built-in agent name.` };
  if (await getAgent(args.name))
    return { error: `An agent named "${args.name}" already exists.` };
  let verified: VerifiedAgentCard;
  try {
    verified = await deps.verifyEndpoint(args.a2aEndpoint, args.tenantId);
  } catch (err) {
    return verificationFailed(err);
  }
  const row = await registerAgent({
    name: args.name,
    kind: "remote",
    displayName: args.displayName ?? verified.displayName,
    // No icon at registration: a custom agent's avatar is gate-hosted and set
    // later by the admin via `agents_regenerate_avatar` (never from the card).
    //
    // The *resolved* endpoint, not what was typed: only the origin of the input
    // was used, and the agent's own card named the path. Storing the input would
    // put a guess where dispatch and the `aud` both read from.
    a2aEndpoint: verified.endpoint,
    tenantId: args.tenantId,
    notifyOn: args.notifyOn,
    // Omitted, gates-core writes the gate's own default, so the stored row
    // always names the budget the agent is held to.
    taskDeadlineSeconds: args.taskDeadlineSeconds,
    contextScope: args.contextScope,
    cardSigningJku: verified.pin.cardSigningJku,
    cardSigningKid: verified.pin.cardSigningKid
  });
  return { ok: true, agent: await present(row) };
}

export type AgentsUpdateArgs = {
  name: string;
  displayName?: string;
  enabled?: boolean;
  a2aEndpoint?: string;
  tenantId?: string;
  notifyOn?: NotifyOn;
  taskDeadlineSeconds?: number;
  contextScope?: ContextScope;
};

export async function agentsUpdate(
  deps: AdminToolDeps,
  args: AgentsUpdateArgs
): Promise<ToolResult> {
  const rejected = ensureUsableName(deps, args.displayName);
  if (rejected) return rejected;

  const target = await requireWritableAgent(args.name);
  if ("error" in target) return target;
  // A re-pointed endpoint is re-verified and must keep the SAME pinned
  // signing identity (Trust-On-First-Use): a different signer is rejected.
  // `displayName` is refreshed from the new card unless the caller explicitly
  // overrides it here. `iconUrl` is NOT touched: the avatar is gate-hosted
  // and admin-generated, so it survives endpoint changes.
  //
  // A changed *tenant* re-verifies for the same reason a changed endpoint does:
  // it re-points the agent at a different agent, and the new tenant has to
  // actually exist there. Skipping it would let a typo register cleanly and
  // fail on the next dispatch instead.
  let verified: VerifiedAgentCard | undefined;
  const tenantId = args.tenantId ?? target.tenantId;
  // Re-verify whenever an endpoint was *supplied*, rather than when it differs
  // from the stored one. The stored value is resolved from the agent's card and
  // the argument is a raw URL whose path is ignored, so comparing them compares
  // two different things: passing the origin of an already-registered agent
  // would read as a change, and passing the resolved endpoint verbatim would
  // read as no change even if the card has since moved.
  if (args.a2aEndpoint !== undefined || tenantId !== target.tenantId) {
    try {
      // With no new URL, re-resolve against the origin already registered.
      verified = await deps.verifyEndpoint(
        args.a2aEndpoint ?? target.a2aEndpoint,
        tenantId,
        pinOf(target)
      );
    } catch (err) {
      return verificationFailed(err);
    }
  }
  const updated = await updateAgent(args.name, {
    displayName: args.displayName ?? verified?.displayName,
    enabled: args.enabled,
    notifyOn: args.notifyOn,
    // Omitted leaves the stored budget alone, the same patch semantics as every
    // field here. Back to the default means naming the default.
    taskDeadlineSeconds: args.taskDeadlineSeconds,
    contextScope: args.contextScope,
    // What was verified is written together, or not at all: the endpoint the card
    // named, never the raw argument, and the tenant and key it was verified for. An
    // update that overlaps this one may have changed any of them since `target` was
    // read, and a row mixing the two would address an agent nobody verified.
    ...(verified
      ? {
          a2aEndpoint: verified.endpoint,
          tenantId,
          cardSigningJku: verified.pin.cardSigningJku,
          cardSigningKid: verified.pin.cardSigningKid
        }
      : {})
  });
  return { ok: true, agent: updated ? await present(updated) : null };
}

export async function agentsAllowChannel(
  { adapter }: AdminToolDeps,
  args: { name: string; channelId: string }
): Promise<ToolResult> {
  const target = await requireWritableAgent(args.name);
  if ("error" in target) return target;
  if (adapter.onboarding?.isDirectMessage(args.channelId)) {
    return {
      error:
        "DM channels are reserved for the onboarding agent and cannot be assigned to custom agents."
    };
  }
  if (isAdminChannel(args.channelId)) {
    return { error: "The admin channel cannot be assigned to custom agents." };
  }
  await attachAgentChannel({
    agentName: args.name,
    channelId: args.channelId
  });
  return { ok: true, agent: await present(target) };
}

export async function agentsRevokeChannel(args: {
  name: string;
  channelId: string;
}): Promise<ToolResult> {
  const target = await requireWritableAgent(args.name);
  if ("error" in target) return target;
  await detachAgentChannel(args.name, args.channelId);
  return { ok: true, agent: await present(target) };
}

export async function agentsRegenerateAvatar(
  deps: AdminToolDeps,
  args: { name: string; instructions?: string }
): Promise<ToolResult> {
  const target = await requireWritableAgent(args.name);
  if ("error" in target) return target;
  const result = await newAvatar(
    deps,
    target.name,
    `an AI assistant named "${target.displayName ?? target.name}" — a friendly, distinctive mascot or emblem representing this agent's persona.`,
    args.instructions
  );
  if ("error" in result) return result;
  return {
    ok: true,
    agent: await present({ ...target, ...result }),
    note: `Avatar generated for "${args.name}" — it appears on the agent's next reply.`
  };
}

/** Delete a custom agent and its channel mappings. */
export async function agentsDelete(args: {
  name: string;
}): Promise<ToolResult> {
  const target = await requireWritableAgent(args.name);
  if ("error" in target) return target;
  await unregisterAgent(args.name);
  return { ok: true, deleted: args.name };
}

/**
 * Re-read a custom agent's AgentCard and pin the signing identity it now
 * advertises.
 *
 * The deliberate hole in Trust-On-First-Use. TOFU is what makes a validly-signed
 * token from *any other* key a rejection rather than a login, so every other path
 * treats a changed signer as an attack: `agentsUpdate` refuses outright, and
 * gates-core rejects its callbacks because the token "does not name the agent's pinned
 * signing key". But an operator who rotates their own agent's key is not
 * an attacker, and without this their only recourse is deleting the agent and
 * registering it again, which drops its channel mappings and its avatar to fix
 * a single column.
 *
 * Nothing but the pin moves: the card is re-read at the endpoint and tenant
 * already on the row, so this cannot re-point an agent somewhere else. A card
 * that still names the pinned key is a no-op, and says so.
 */
export async function agentsRepin(
  deps: AdminToolDeps,
  args: { name: string }
): Promise<ToolResult> {
  const target = await requireWritableAgent(args.name);
  if ("error" in target) return target;

  let verified: VerifiedAgentCard;
  try {
    // Without the pin: a card signed by another key is what this is for.
    verified = await deps.verifyEndpoint(target.a2aEndpoint, target.tenantId);
  } catch (err) {
    return verificationFailed(err);
  }

  const { cardSigningJku: jku, cardSigningKid: kid } = verified.pin;
  if (jku === target.cardSigningJku && kid === target.cardSigningKid) {
    return {
      ok: true,
      changed: false,
      note:
        `"${args.name}" is already pinned to the key its card advertises ` +
        `(kid \`${kid}\`). Nothing to change.`
    };
  }

  await updateAgent(args.name, { cardSigningJku: jku, cardSigningKid: kid });
  return {
    ok: true,
    changed: true,
    previous: { jku: target.cardSigningJku, kid: target.cardSigningKid },
    pinned: { jku, kid },
    note: `Re-pinned agent "${args.name}" to signing key "${kid}".`
  };
}

// ---------------------------------------------------------------------------
// agents_domains: the allow-list of domains for remote (custom) agents.
// ---------------------------------------------------------------------------

export async function agentsDomainsList(): Promise<ToolResult> {
  return {
    approvedDomains: await getAllowedRemoteAgentDomains(),
    note:
      "Each entry covers that domain and all its subdomains. " +
      "An empty list means no custom (remote) agents are approved."
  };
}

export async function agentsDomainsAdd(args: {
  domain: string;
}): Promise<ToolResult> {
  try {
    return {
      ok: true,
      approvedDomains: await approveAgentDomain(args.domain),
      note:
        "Every approved domain covers all its subdomains. " +
        "Only add domains your organization fully controls."
    };
  } catch (err) {
    if (err instanceof InvalidEndpointError) return { error: err.message };
    throw err;
  }
}

export async function agentsDomainsRemove(args: {
  domain: string;
}): Promise<ToolResult> {
  return { ok: true, approvedDomains: await withdrawAgentDomain(args.domain) };
}

// ---------------------------------------------------------------------------
// Avatar generation, for the admin's own and for custom agents'.
// ---------------------------------------------------------------------------

/** Give `name` a new avatar, and return its URL on the gate. */
async function newAvatar(
  { adapter, options, makeAvatar }: AdminToolDeps,
  name: string,
  subject: string,
  instructions?: string
): Promise<{ iconUrl: string } | { error: string }> {
  try {
    const prompt = avatarPrompt(adapter.platform, subject, instructions);
    const iconUrl = options.publicOrigin + (await makeAvatar(name, prompt));
    await updateAgent(name, { iconUrl });
    return { iconUrl };
  } catch (err) {
    return { error: `Avatar generation failed: ${(err as Error).message}` };
  }
}

// ---------------------------------------------------------------------------
// self_*: the admin agent mutates its OWN identity (avatar, display name).
// ---------------------------------------------------------------------------

export async function selfSetAvatar(
  deps: AdminToolDeps,
  args: { instructions?: string }
): Promise<ToolResult> {
  const result = await newAvatar(
    deps,
    "admin",
    "a team's Dynamic Agents admin assistant — a friendly, professional mascot or emblem. It must have a robot face or head, but not be a literal human.",
    args.instructions
  );
  if ("error" in result) return result;
  return {
    ok: true,
    iconUrl: result.iconUrl,
    note: "Avatar regenerated — it appears on the admin agent's next reply."
  };
}

export async function selfSetDisplayName(
  deps: AdminToolDeps,
  args: { displayName: string }
): Promise<ToolResult> {
  const rejected = ensureUsableName(deps, args.displayName);
  if (rejected) return rejected;
  const admin = await updateAgent("admin", { displayName: args.displayName });
  return {
    ok: true,
    displayName: admin && shownName(admin),
    note: "Display name updated — it appears on the admin agent's next reply."
  };
}

// ---------------------------------------------------------------------------

/** Build the admin's tool set. Every tool, on the one admin instance. */
export function buildAdminTools(deps: AdminToolDeps): ToolSet {
  const { defaultTaskDeadlineSeconds, defaultContextScope } = deps.options;
  const { platform } = deps.adapter;
  const defaultDeadline = duration(defaultTaskDeadlineSeconds);
  // Shared safety note appended to each agents_domains_* description.
  const domainsHelp =
    "Each approved domain covers that domain and all its subdomains (e.g. " +
    "approving 'myorg.workers.dev' allows any agent hosted under it). Only add " +
    "domains your organization fully controls: A2A trusts the endpoint domain " +
    "for cryptographic key verification, so any subdomain of an approved entry " +
    "can host a verified agent. Shared platform roots (workers.dev, etc.) are " +
    "permanently blocked regardless. An empty list disables all remote agents.";

  return {
    agents_read: tool({
      description: "List or look up agents. Omit `name` to list all.",
      inputSchema: z.object({
        name: z.string().optional().describe("Exact agent name to look up")
      }),
      execute: (args) => agentsRead(args)
    }),
    agents_create: tool({
      description:
        "Register a new custom agent. Verifies the A2A " +
        "endpoint and pins its signing identity. A custom agent has no avatar " +
        "until you generate one with agents_regenerate_avatar.",
      inputSchema: z.object({
        name: z
          .string()
          .regex(
            /^[a-z0-9_-]+$/,
            "Agent name must be a lowercase slug (a-z, 0-9, _ or -)"
          )
          .describe("Unique agent name"),
        displayName: z.string().optional(),
        a2aEndpoint: z
          .string()
          .describe(
            "Any URL on the agent's host (required) — an origin, an endpoint, " +
              "or a card URL all work. Only the host is used: the agent's own " +
              "published card names the real endpoint, so paste whatever the " +
              "agent's developer gave you without worrying about the path."
          ),
        tenantId: z
          .string()
          .trim()
          .min(1)
          .describe(
            "Which agent at that endpoint (required). One endpoint can serve " +
              "several agents, so the URL alone does not identify one — the " +
              "agent's operator gives you this id (e.g. `generic`). It is sent " +
              "on every request and verified against the agent's card at " +
              "registration."
          ),
        notifyOn: z
          .enum(["mention", "channel_messages"])
          .describe(
            "When the agent is woken (required): `mention` = only on a name mention; `channel_messages` = every channel message"
          ),
        taskDeadlineSeconds: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(
            "How long this agent gets to finish one turn before the gate " +
              `stops the task, in seconds. Omit for the default, ${defaultDeadline}. Any ` +
              "positive whole number; there is no upper limit."
          ),
        contextScope: z
          .enum(CONTEXT_SCOPES)
          .optional()
          .describe(
            "Which messages share one session with this agent. A session is " +
              "the agent's message history and the work it has in progress; " +
              "its long-term memory is separate, and shared by all of its " +
              "sessions. `agent`: one session across every channel the agent " +
              "is in. `channel`: one session per channel, shared by every " +
              `thread in it. \`thread\`: one session per ${platform} thread, which a ` +
              "later message in that thread always continues, even after the " +
              `agent has replied. Omit for the default, \`${defaultContextScope}\`.`
          )
      }),
      execute: (args) => agentsCreate(deps, args)
    }),
    agents_update: tool({
      description:
        "Change a custom agent's fields (display name, enabled, endpoint, " +
        "notifyOn, taskDeadlineSeconds, contextScope). Built-in agents " +
        "cannot be modified.",
      inputSchema: z.object({
        name: z.string(),
        displayName: z.string().optional(),
        enabled: z
          .boolean()
          .optional()
          .describe(
            "Set false to disable — disabled agents receive no messages and won't be routed to"
          ),
        a2aEndpoint: z
          .string()
          .optional()
          .describe(
            "Re-point the agent at a host. Any URL on it; the path is ignored " +
              "and the card is re-read, so supplying this always re-verifies."
          ),
        tenantId: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe(
            "Change which agent at the endpoint this row addresses. Re-verifies " +
              "against the agent's card, same as changing the endpoint does."
          ),
        notifyOn: z
          .enum(["mention", "channel_messages"])
          .optional()
          .describe(
            "Change when the agent is woken: mention vs channel_messages"
          ),
        taskDeadlineSeconds: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(
            "Change how long this agent gets to finish one turn before the " +
              "gate stops the task, in seconds. Omit to leave it " +
              `unchanged; pass ${defaultTaskDeadlineSeconds} to put it back to the default, ${defaultDeadline}. Any ` +
              "positive whole number; there is no upper limit. The new " +
              "value applies to the agent's next turns: a turn already running " +
              "keeps the limit it started with."
          ),
        contextScope: z
          .enum(CONTEXT_SCOPES)
          .optional()
          .describe(
            "Change which messages share one session with this agent: " +
              "`agent` (one session across every channel), `channel` (one per " +
              `channel, shared by its threads) or \`thread\` (one per ${platform} ` +
              "thread), as agents_create describes. Omit to leave it " +
              "unchanged. It applies to tasks started after the change: a task " +
              "already open stays in its session. Sessions under the old scope " +
              "are not continued under the new one; the agent's long-term " +
              "memory carries over."
          )
      }),
      execute: (args) => agentsUpdate(deps, args)
    }),
    agents_allow_channel: tool({
      description:
        "Make a custom agent routable in a channel (one channel per call).",
      inputSchema: z.object({
        name: z.string(),
        channelId: z
          .string()
          .describe("A channel id to make this agent routable in")
      }),
      execute: (args) => agentsAllowChannel(deps, args)
    }),
    agents_revoke_channel: tool({
      description:
        "Stop routing a custom agent in a channel (one channel per call).",
      inputSchema: z.object({
        name: z.string(),
        channelId: z
          .string()
          .describe("A channel id to stop routing this agent in")
      }),
      execute: (args) => agentsRevokeChannel(args)
    }),
    agents_regenerate_avatar: tool({
      description:
        "AI-generate a new avatar for a custom agent (optionally with art direction).",
      inputSchema: z.object({
        name: z.string(),
        instructions: z
          .string()
          .optional()
          .describe(
            "Optional art direction for the avatar: style, colors, motifs, mood"
          )
      }),
      execute: (args) => agentsRegenerateAvatar(deps, args)
    }),
    agents_delete: tool({
      description:
        "Delete a custom agent and its channel mappings. Irreversible: the " +
        "agent, its channels and its pending tasks are removed for good.",
      inputSchema: z.object({ name: z.string() }),
      execute: (args) => agentsDelete(args)
    }),
    agents_repin: tool({
      description:
        "Re-read a custom agent's AgentCard and pin the signing key it now " +
        "advertises. Use when an agent's replies are not delivered because its " +
        'token "does not name the agent\'s pinned signing key": its operator ' +
        "rotated the key. Nothing but the pin changes — the endpoint, " +
        "tenant, channels and avatar are untouched.",
      inputSchema: z.object({ name: z.string() }),
      execute: (args) => agentsRepin(deps, args)
    }),
    agents_domains_list: tool({
      description: `List approved domains for remote (custom) A2A agents. ${domainsHelp}`,
      inputSchema: z.object({}),
      execute: () => agentsDomainsList()
    }),
    agents_domains_add: tool({
      description: `Approve a domain for remote (custom) A2A agents. ${domainsHelp}`,
      inputSchema: z.object({
        domain: z
          .string()
          .describe("Domain to approve (covers all its subdomains)")
      }),
      execute: (args) => agentsDomainsAdd(args)
    }),
    agents_domains_remove: tool({
      description: `Remove a domain from the remote-agent approved list. ${domainsHelp}`,
      inputSchema: z.object({
        domain: z.string().describe("Domain to remove from the approved list")
      }),
      execute: (args) => agentsDomainsRemove(args)
    }),
    // Self-service identity: the admin changes how it shows on the platform.
    self_set_avatar: tool({
      description:
        `Change your own avatar (the admin agent's ${platform} presence). ` +
        "AI-generates a new avatar, with any art direction you give it. " +
        "Takes effect on your next reply.",
      inputSchema: z.object({
        instructions: z
          .string()
          .optional()
          .describe(
            "Optional art direction for the avatar: style, colors, motifs, mood"
          )
      }),
      execute: (args) => selfSetAvatar(deps, args)
    }),
    self_set_display_name: tool({
      description:
        `Change your own display name (the admin agent's ${platform} presence). ` +
        "Takes effect on your next reply.",
      inputSchema: z.object({
        displayName: z
          .string()
          .trim()
          .min(1)
          .describe("The admin agent's new display name")
      }),
      execute: (args) => selfSetDisplayName(deps, args)
    })
  };
}
