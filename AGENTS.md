# AGENTS.md: working in `@dynamicagents/gates-builtins`

The agents a gate built on `@dynamicagents/gates-core` comes with: Agents Admin and
onboarding. They are written once, in `src/shared/`, and each adapter's own part of them is
a subpath named after it. The only one so far is `./slack`. [`README.md`](README.md) covers
how a deploying gate installs them. This file holds the rules for changing them.

**Read this with the workspace's `AGENTS.md`.** The rules that span the gate
repositories live one level up, in `dev-gates`: where a change goes, the release order,
and how a pull request is handled. A session started inside this repository may never be
shown it, because each repository is its own root.

---

## Why this is a package of its own

The built-ins are agents, so they run on `@dynamicagents/agents-core` and its `think`
harness. gates-core and gates-adapters never import those, or every gate's core would
follow the agent side's release train. This package is where the two sides meet, and it
follows both.

---

## What is shared, and what is an adapter's

The words are gates-core's: an **adapter** is the code that connects a gate to a platform,
and the **platform** is Slack itself. A subpath here, and what it exports, is named after
the adapter: `gates-adapters/slack` has `slackAdapter`, and `gates-builtins/slack` has
`slackBuiltins`.

**`src/shared/` knows no adapter.** What one differs in, it says in a `BuiltinsAdapter`
([`src/shared/adapter.ts`](src/shared/adapter.ts)): the platform's name, which display names
are refused, and, for onboarding, how a direct message is told. The `no-restricted-imports`
rule in [`eslint.config.js`](eslint.config.js) keeps every adapter out of there, and its
specs run on one that is nothing like Slack ([`test/helpers/foo.ts`](test/helpers/foo.ts)),
so a word or an id of Slack's left in fails.

**A member is added for a difference an adapter has**, never for one it might have. A
change every gate should get goes in `src/shared/`, with no member at all.

**Which built-ins a gate has is its adapter's to say.** Every gate has Agents Admin, since
gates-core requires it. It has onboarding when its adapter has an `onboarding` part, which
Slack's always does, with no switch.

**A gate imports one subpath.** `./slack` exports its function and the classes its gate
declares, so `./shared` is for whoever writes an adapter. `forbidRootExport` in
[`devkit.config.mjs`](devkit.config.mjs) fails a root barrel, so a gate's bundle holds
nothing of an adapter it does not run.

---

## The built-ins

| area             | where                                                                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| installing       | [`builtins.ts`](src/shared/builtins.ts) (`createBuiltins`), [`config.ts`](src/shared/config.ts)                                                                                     |
| the endpoint     | [`worker.ts`](src/shared/worker.ts), with the agents' cards                                                                                                                         |
| who is who       | [`identity.ts`](src/shared/identity.ts)                                                                                                                                             |
| each agent       | [`admin/`](src/shared/admin/agent.ts), [`onboarding/`](src/shared/onboarding/agent.ts): its soul, its tools and its three classes                                                   |
| what both use    | [`host.ts`](src/shared/host.ts), [`session.ts`](src/shared/session.ts), [`model.ts`](src/shared/model.ts), [`soul.ts`](src/shared/soul.ts), [`registry.ts`](src/shared/registry.ts) |
| avatars          | [`avatar-store.ts`](src/shared/avatar-store.ts), [`admin/avatar.ts`](src/shared/admin/avatar.ts)                                                                                    |
| bindings         | [`env.ts`](src/shared/env.ts) (`BuiltinsEnv`)                                                                                                                                       |
| Slack's own part | [`adapter.ts`](src/slack/adapter.ts), [`env.ts`](src/slack/env.ts)                                                                                                                  |

**Deployed gates hold data under these names, so none of them changes**: the Durable
Object classes and their bindings, the identity keys (`admin`, and `onboarding:` followed
by the direct message's channel id), the avatar store's instance name and key layout, and
the paths in the README. A renamed class needs a migration in every gate's own
`wrangler.jsonc`, and a changed key starts that agent afresh, with none of its
conversations or memory.

**The channel is the permission.** Whoever can post in the admin channel may use every
one of the admin's tools, so no tool checks who is asking. What keeps the tools there is
checked three times, and a change here keeps all three: gates-core mints the admin's
identity for that channel only, the mounted tenant accepts no other
([`worker.ts`](src/shared/worker.ts)), and the session refuses to build its tools on any
other object ([`admin/agent.ts`](src/shared/admin/agent.ts)).

**Agents Admin never shares a class with another agent.** Every built-in has a host, an
identity and a session class of its own, however alike they look, so the admin's tools
are in no other agent's code. What two agents share is a base class or a function, never
the class itself.

**Onboarding has only what it uses.** It answers anyone who can write to the gate, so its
session names the few tools it offers ([`onboarding/agent.ts`](src/shared/onboarding/agent.ts))
and one the harness adds later stays out. It keeps no memory: a direct message is one
conversation, by the `contextScope` it declares in [`identity.ts`](src/shared/identity.ts),
and that is all it knows of a person.

**Each person has an onboarding instance of their own.** An instance runs its turns one at a
time, so one shared by everybody would make each person wait for the others' replies. An
idle one costs its storage alone.

**Nothing here is one gate's.** A soul or a tool description says what gates-core's
`gateOptions()` says: the admin channel, the default deadline, the default context scope. The specs' gate ([`test/helpers/gate.ts`](test/helpers/gate.ts)) has defaults
unlike the usual ones, so that text written for another gate fails.

**A built-in cannot be rewritten by talking to it.** Of the `definition_*` tools its
session offers `definition_read` alone ([`session.ts`](src/shared/session.ts)), because the
others change its soul, its skills or its servers, and the admin reads text other agents
wrote. Onboarding is offered none of them. `addToSoul` is the gate's code, and goes after
the soul rather than in place of it.

**Configuration is read when it is needed, never at import.** The Durable Object classes
are constructed by the runtime, so they read `builtinsConfig()`, which `createBuiltins`
fills as the entry module loads. `src/` never reads the ambient `env`: a class has its
own, and passes on what a helper needs.

---

## The test kit is public

[`src/shared/testing/`](src/shared/testing/index.ts) has the agents on a scripted model, and
[`src/slack/testing/`](src/slack/testing/index.ts) is that and a stubbed Slack. Both are
published, because every gate's specs need one, `slack-gate`'s and those
`create-dynamicagents` writes among them. Their exports are an API like the rest, and the
scripted model's words (`tool:`, `ask:`, `boom`) are part of it.

---

## Peers and releases

Every package a gate also uses is a `peerDependency`, held inside one minor while it is
0.x. Two copies of `agents`, or of gates-core, would each keep their own state, and a
type from one is not a type from the other. gates-adapters is an optional one, since
only `./slack` imports it. The `devDependency` is what this repository
builds and tests against, always a published version.

This package follows both sides, so it is released after them: agents-core, then
agents-harnesses, and gates-core, then gates-adapters, then this. A breaking release of
any of them needs one here before a gate can take it.

**Development lands on `main`, and a release is a PR that bumps the version**, with
`npm version`, never by hand. A merge without a bump ships nothing. A version bump
reaching `main` is what ships it: on the first green Test run for a commit carrying that
version, [`.github/workflows/release.yml`](.github/workflows/release.yml) calls the
train's release protocol, devkit's `.github/workflows/npm-release.yml`, which publishes
over OIDC and only then cuts the tag.

---

## Working here

```bash
npm run check   # peer ranges, comment paths, types:check, prettier, eslint, tsc, build, verify:exports
npm test        # vitest, inside real workerd
npm run types   # regenerate worker-configuration.d.ts, then commit it
```

Run `check`, not only `test`: vitest transpiles specs without typechecking them.

Specs live next to the code they test (`src/**/*.spec.ts`) and run inside workerd
against the bindings `wrangler.jsonc` declares for [`test/worker.ts`](test/worker.ts),
a Slack gate wired as the README says. `test/` holds no specs, only what they share.
[`src/slack/builtins.spec.ts`](src/slack/builtins.spec.ts) drives both agents end to
end, from a signed Slack message to the reply. A spec that touches storage calls
`useStorageReset()` itself, from `@dynamicagents/gates-core/testing`.

A path a comment names is checked by `npm run verify:references`, from the
`@dynamicagents/devkit` devDependency. A path into another repository is not checkable
from this checkout, so name that module in prose instead.
