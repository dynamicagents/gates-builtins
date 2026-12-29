import type { DefinitionDefaults, Harness } from "@dynamicagents/agents-core";
import { StepAgent } from "@dynamicagents/agents-core/agent";
import { thinkHarness } from "@dynamicagents/agents-harnesses/think";
import { verifyAgent } from "@dynamicagents/gates-core/agents";
import type { ToolSet } from "ai";
import { avatarStoreFor, iconPath } from "../avatar-store.js";
import { builtinsConfig, configOf } from "../config.js";
import type { BuiltinsEnv, ObjectEnv } from "../env.js";
import { BuiltinHost } from "../host.js";
import { callerKeyOf, isAdminKey } from "../identity.js";
import { BuiltinSession } from "../session.js";
import { withAddition } from "../soul.js";
import { generateAvatar } from "./avatar.js";
import { adminSoul } from "./soul.js";
import { buildAdminTools } from "./tools.js";

/**
 * Refuse to hand the admin's tools to any object but the admin's own.
 *
 * The gate mints one admin key, and the mounted tenant refuses any other identity
 * at the edge (`../worker.ts`). agents-core's task workflow resolves a task's host
 * and identity from the `callerKey` it persisted with the task, never back through
 * that edge, so this checks the one thing an object is sure of: its own name. A
 * turn's claim about who it is for is not evidence, and a durable name is.
 *
 * Throwing fails the turn, which is the loud outcome: the task ends, the thread
 * is told, and no tool has run.
 */
export function assertAdminInstance(name: string): void {
  if (!isAdminKey(callerKeyOf(name))) {
    throw new Error(`AdminSession: not the admin instance: ${name}`);
  }
}

/** The admin's conversation in one A2A context, with the registry tools. */
export class AdminSession extends BuiltinSession {
  protected readonly tenant = "admin";

  override getTools(): ToolSet {
    // The session's own name is its context's hash; its caller key is the
    // identity's name, which is the scope the gate minted.
    assertAdminInstance(this.callerKey());
    return {
      ...super.getTools(),
      ...buildAdminTools({
        adapter: builtinsConfig().adapter,
        verifyEndpoint: verifyAgent,
        makeAvatar: async (name, prompt) => {
          const { data, contentType } = await generateAvatar(
            this.env,
            prompt,
            { agent: this.tenant, taskId: this.turnTaskId(), phase: "turn" },
            builtinsConfig().admin.avatarModel
          );
          const store = avatarStoreFor(this.env);
          const { key } = await store.putIcon(data, contentType, name);
          return iconPath(name, key, contentType);
        }
      })
    };
  }
}

/**
 * The admin agent (`{origin}#admin`), managing the agent registry from the admin
 * channel. One instance: the gate mints that one key, and the mounted tenant
 * accepts no other.
 *
 * The job, the A2A task and the sessions are agents-core's. What is this agent is
 * its soul, a memory its conversations share, and the session above.
 */
export class AdminIdentity extends StepAgent<ObjectEnv> {
  protected readonly memory = true;

  protected definitionDefaults(): DefinitionDefaults {
    const { adapter } = builtinsConfig();
    return {
      soul: withAddition(
        adminSoul(adapter.platform),
        configOf("admin").addToSoul
      )
    };
  }

  protected harness(): Harness {
    return thinkHarness(this, AdminSession);
  }
}

/**
 * The admin's task host, whose tasks run on `AdminIdentity`. One instance, named
 * by the caller scope agents-core composes from the gate's origin and the identity
 * key the gate mints (`{origin}#admin`).
 */
export class AdminHost extends BuiltinHost {
  protected readonly hostBinding: keyof BuiltinsEnv = "AdminHost";
  protected readonly stepAgentBinding: keyof BuiltinsEnv = "AdminIdentity";
}
