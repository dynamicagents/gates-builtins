# @dynamicagents/gates-builtins

The agents a Dynamic Agents gate comes with, hosted in the gate's own Worker:

- **Agents Admin** manages the gate's agents, from the admin channel. Every gate has it.
- **Onboarding** answers whoever writes to the gate directly. A gate has it when its
  adapter does. Each direct message is one conversation, carried on whenever that person
  writes, and it keeps nothing outside it.

The agents are the same on every gate. What an adapter changes in them is its own subpath, named after the adapter as in
[`@dynamicagents/gates-adapters`](https://github.com/dynamicagents/gates-adapters). There
is no root export.

| subpath            | who imports it            | what it is                                                            |
| ------------------ | ------------------------- | --------------------------------------------------------------------- |
| `./slack`          | a gate on Slack           | both agents, with Slack's part filled in. A Slack gate needs no other |
| `./slack/testing`  | its specs                 | the agents on a scripted model, and a stubbed Slack                   |
| `./shared`         | an adapter of your own    | the agents, and `createBuiltins` to give your adapter's part to       |
| `./shared/testing` | the specs of a gate on it | the agents on a scripted model                                        |

They run on [`@dynamicagents/agents-core`](https://github.com/dynamicagents/agents-core)
and its `think` harness, and the gate calls them as it calls any other agent, over A2A
with the same tokens.

```bash
npm install @dynamicagents/gates-builtins \
  @dynamicagents/gates-core @dynamicagents/gates-adapters \
  @dynamicagents/agents-core @dynamicagents/agents-harnesses \
  @cloudflare/think @cloudflare/computer agents ai @ai-sdk/openai just-bash zod
```

All but the first are peer dependencies: the gate installs each once, and everything
in it shares that copy. `gates-adapters` is an optional one, for `./slack` alone: a gate
on an adapter of your own leaves it out.

## Slack

`slackBuiltins` is what a Slack gate passes to gates-core's `createGate`: both agents,
always. Call the two functions once, at the top level of the Worker's entry module,
because every Workflow and Durable Object loads that module too:

```ts
import { env } from "cloudflare:workers";
import { slackAdapter } from "@dynamicagents/gates-adapters/slack";
import { slackBuiltins } from "@dynamicagents/gates-builtins/slack";
import { createGate } from "@dynamicagents/gates-core/worker";

const gate = createGate<Env>({
  adapter: slackAdapter({ teamId: env.SLACK_TEAM_ID }),
  builtins: slackBuiltins({
    admin: {
      model: { id: "openai/luna", effort: "max" },
      addToSoul: "Every agent name starts with its team, like design-review."
    },
    onboarding: { model: { id: "openai/luna", effort: "max" } }
  }),
  options: {
    publicOrigin: env.PUBLIC_ORIGIN,
    adminChannelId: env.ADMIN_CHANNEL_ID,
    hitlTtlSeconds: 7 * 24 * 60 * 60,
    defaultTaskDeadlineSeconds: 60 * 60,
    taskRetentionSeconds: 30 * 24 * 60 * 60,
    defaultContextScope: "channel"
  }
});

// The runtime resolves each Workflow's and Durable Object's `class_name` from the
// entry module's exports. Re-export the classes by name so `wrangler types` can
// name each one in `Env`.
export {
  CancelWorkflow,
  GateRegistry,
  MessageWorkflow
} from "@dynamicagents/gates-core/worker";
export { SyncNamesWorkflow } from "@dynamicagents/gates-adapters/slack";
export {
  AdminHost,
  AdminIdentity,
  AdminSession,
  AvatarStore,
  OnboardingHost,
  OnboardingIdentity,
  OnboardingSession
} from "@dynamicagents/gates-builtins/slack";
export { OneStepWorkflow } from "@dynamicagents/agents-core/workflow";

export default {
  fetch: gate.fetch,
  scheduled: gate.scheduled
} satisfies ExportedHandler<Env>;
```

### What you configure

- **`model`** is per agent, and must support function calling. `id` is a Workers AI
  model (`@cf/…`) or another provider's as AI Gateway spells it (`openai/…`). Both are
  reached over the `AI` binding, so there is no provider key in the Worker: another
  provider's model is paid for by a key stored on the gateway, or else by the account's
  [Unified Billing](https://developers.cloudflare.com/ai-gateway/features/unified-billing/)
  credits, which need no key.
- **`effort`** is how hard the model reasons. It goes only with an `openai/…` model, and
  the types refuse it on any other.
- **`addToSoul`** is optional text for the end of that agent's soul, which is its system
  prompt, under the heading "From the people who run this gate". It adds and never
  replaces, because the soul also explains the agent's tools. Nobody can change it from
  Slack. Onboarding's is the place to say how to reach the admins: it sends people to
  "the admin channel" without naming it, since most of them can't see a private one.
- **`avatarModel`** is Agents Admin's alone, and optional: what it makes avatars with.
  Without one, that is OpenAI's `gpt-image-2.6-flare` at medium quality, paid for as any
  `openai/…` model is. A gate with neither a key nor credits for its avatar model can't
  generate avatars, and everything else works.

To change it, name a text-to-image model from [Cloudflare's
catalog](https://developers.cloudflare.com/ai/models/), and in `input` whatever else to
send it, as that model's page names it:

```ts
admin: {
  model: { id: "openai/luna", effort: "max" },
  avatarModel: {
    id: "google/nano-banana-3",
    input: { aspect_ratio: "1:1", output_format: "jpg" }
  }
}
```

The model has to take a `prompt` and answer with one `image`, as most there do, and the
image has to be a JPEG, a PNG or a WebP.

The rest they read from the `options` `createGate` is given: the defaults they tell
people, and the gate's own address, the only one they take tokens from. So a gate needs no
`GATE_ORIGINS`.

### What you bind

Keep every `binding` and `class_name` as shown: the packages reach them by these names.
[gates-adapters](https://github.com/dynamicagents/gates-adapters#slack) has the rest of
a Slack gate's setup: its variables, the Slack app and the cron trigger.

```jsonc
// wrangler.jsonc
"compatibility_flags": ["nodejs_compat"],
"ai": { "binding": "AI", "remote": true },
// Every document a built-in writes is a repository here.
"artifacts": [{ "binding": "ARTIFACTS", "namespace": "acme-gate" }],
"durable_objects": {
  "bindings": [
    { "name": "GATE_REGISTRY", "class_name": "GateRegistry" },
    { "name": "AdminHost", "class_name": "AdminHost" },
    { "name": "AdminIdentity", "class_name": "AdminIdentity" },
    { "name": "OnboardingHost", "class_name": "OnboardingHost" },
    { "name": "OnboardingIdentity", "class_name": "OnboardingIdentity" },
    { "name": "AvatarStore", "class_name": "AvatarStore" }
  ]
},
"migrations": [
  {
    "tag": "v1",
    "new_sqlite_classes": [
      "GateRegistry",
      "AdminHost",
      "AdminIdentity",
      "OnboardingHost",
      "OnboardingIdentity",
      "AvatarStore"
    ]
  }
],
// Prefix every name with the Worker's: Cloudflare scopes them to the account.
"workflows": [
  { "name": "acme-gate-message-workflow", "binding": "MESSAGE_WORKFLOW", "class_name": "MessageWorkflow" },
  { "name": "acme-gate-cancel-workflow", "binding": "CANCEL_WORKFLOW", "class_name": "CancelWorkflow" },
  { "name": "acme-gate-sync-names-workflow", "binding": "SYNC_NAMES_WORKFLOW", "class_name": "SyncNamesWorkflow" },
  { "name": "acme-gate-one-step-workflow", "binding": "ONE_STEP_WORKFLOW", "class_name": "OneStepWorkflow" }
]
```

The sessions take no binding: each lives inside its identity.

One secret is the built-ins' own, `A2A_SIGNING_KEY`: an Ed25519 private JWK with a
`kid`, which signs their replies and the links to the documents they write. Keep it
apart from the gate's `GATE_JWT_PRIVATE_KEY`, so no one key signs two kinds of token.
`npx devkit-keygen`, from `@dynamicagents/devkit`, prints one.

`SlackBuiltinsEnv` ([`src/slack/env.ts`](src/slack/env.ts)) is the whole list as a type.
The Worker's generated `Env` satisfies it under the same names.

### What it serves

On the gate's own address, beside gates-core's routes and Slack's:

| path                           | what                                                          |
| ------------------------------ | ------------------------------------------------------------- |
| `/agents/a2a`                  | the built-ins' endpoint, which only this gate's tokens open   |
| `/agents/jwks.json`            | the public half of their signing key                          |
| `/.well-known/agent-card.json` | a card that says which agents are here                        |
| `/icons/…`                     | the avatars Agents Admin generates                            |
| `/a/…`                         | the documents they write, each at a signed link that runs out |

## An adapter of your own

An adapter you wrote for gates-core gets these agents too. Say what it changes in them,
in a function of its own beside it, as `slackBuiltins` is beside `slackAdapter`:

```ts
import type { GateBuiltins } from "@dynamicagents/gates-core";
import {
  createBuiltins,
  type BuiltinConfig,
  type BuiltinsAdapter,
  type BuiltinsConfig
} from "@dynamicagents/gates-builtins/shared";

const fooBuiltinsAdapter: BuiltinsAdapter = {
  // The platform, as the agents name it.
  platform: "Bar",
  // Why a display name somebody chose is refused, or null.
  refuseDisplayName: (name) =>
    name.includes("@all") ? "A display name cannot mention @all." : null,
  // Leave this out, and the gate has Agents Admin alone.
  onboarding: {
    isDirectMessage: (channelId) => /^private-[0-9]+$/.test(channelId)
  }
};

interface FooBuiltinsConfig extends Omit<BuiltinsConfig, "adapter"> {
  onboarding: BuiltinConfig;
}

export function fooBuiltins(config: FooBuiltinsConfig): GateBuiltins<Env> {
  return createBuiltins<Env>({ ...config, adapter: fooBuiltinsAdapter });
}
```

[`src/shared/adapter.ts`](src/shared/adapter.ts) says what each member must do. A gate then
calls `fooBuiltins`, and exports the classes above from `./shared` and binds them: all of
them, or without the `Onboarding…` ones when the adapter has no such agent.

## Testing a gate

Workers AI has no local mode, so a gate's specs run its built-ins on a scripted model.
Everything else is the real thing: a signed Slack message goes in, through the gate and
the agent, and the reply comes out.

The two session classes have no binding, so the pool has to be told of them:

```ts
// vitest.config.ts
cloudflareTest({
  wrangler: { configPath: "./wrangler.jsonc" },
  remoteBindings: false,
  additionalExports: {
    AdminSession: "DurableObject",
    OnboardingSession: "DurableObject"
  }
});
```

Then write to the gate as a person would:

```ts
import { env } from "cloudflare:workers";
import { useStorageReset } from "@dynamicagents/gates-core/testing";
import {
  SCRIPTED_REPLY,
  eventually,
  stubSlack,
  useScriptedModels
} from "@dynamicagents/gates-builtins/slack/testing";
import { expect, it } from "vitest";

useStorageReset();
useScriptedModels();

it("answers in the admin channel", async () => {
  const slack = stubSlack({
    origin: env.PUBLIC_ORIGIN,
    teamId: env.SLACK_TEAM_ID
  });
  await slack.say(env.ADMIN_CHANNEL_ID, "hello");
  await eventually(() => slack.posts.length === 1);
  expect(slack.posts[0].text).toBe(SCRIPTED_REPLY);
});
```

`stubSlack` needs no cleaning up. The gate still has a little to write after it posts a
reply, so the stub keeps the case open until every request is answered, and then puts the
real `fetch` back.

The scripted model answers `tool:<name> <json>` by calling that tool and saying what it
returned, `ask:<question>` by asking it, `boom` by failing, and anything else with
`SCRIPTED_REPLY`. `modelOffers()` is what each agent's model was shown in this case: its
system prompt and its tools.

## Working on this package

```bash
npm install
npm run check   # peer ranges, comment paths, types, prettier, eslint, tsc, build, verify:exports
npm test        # vitest, inside real workerd
```

[`AGENTS.md`](AGENTS.md) has the rules for changing it.

## License

Apache-2.0
