# AGENTS.md: working in `@dynamicagents/gates-builtins`

The agents a gate built on `@dynamicagents/gates-core` comes with, one subpath per
adapter. The only one so far is Slack's, under `./slack`: Agents Admin and onboarding.
[`README.md`](README.md) covers how a deploying gate installs them. This file holds the
rules for changing them.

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

**Which built-ins a gate has is its adapter's to say.** A Slack gate always has both of
its own, with no switch. Another adapter gets a subpath with whatever it needs, and
imports nothing from `./slack`. `forbidRootExport` in
[`devkit.config.mjs`](devkit.config.mjs) fails a root barrel, so a gate's bundle holds
only the built-ins of the adapter it runs.

---

## The Slack built-ins

| area           | where                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| installing     | [`builtins.ts`](src/slack/builtins.ts) (`slackBuiltins`), [`config.ts`](src/slack/config.ts)                                              |
| the endpoint   | [`worker.ts`](src/slack/worker.ts)                                                                                                        |
| who is who     | [`identity.ts`](src/slack/identity.ts)                                                                                                    |
| each agent     | [`admin/`](src/slack/admin/agent.ts), [`onboarding/`](src/slack/onboarding/agent.ts): its soul, its tools, its card and its three classes |
| what is shared | [`host.ts`](src/slack/host.ts), [`session.ts`](src/slack/session.ts), [`model.ts`](src/slack/model.ts), [`soul.ts`](src/slack/soul.ts)    |
| avatars        | [`avatar-store.ts`](src/slack/avatar-store.ts), [`admin/avatar.ts`](src/slack/admin/avatar.ts)                                            |
| bindings       | [`env.ts`](src/slack/env.ts) (`SlackBuiltinsEnv`, on top of the adapter's `SlackEnv`)                                                     |

**Deployed gates hold data under these names, so none of them changes**: the Durable
Object classes and their bindings, the identity keys (`admin`, `onboarding:{D…}`), the
avatar store's instance name and key layout, and the paths in the README. A renamed
class needs a migration in every gate's own `wrangler.jsonc`, and a changed key starts
that agent's memory empty.

**The channel is the permission.** Whoever can post in the admin channel may use every
one of the admin's tools, so no tool checks who is asking. What keeps the tools there is
checked three times, and a change here keeps all three: gates-core mints the admin's
identity for that channel only, the mounted tenant accepts no other
([`worker.ts`](src/slack/worker.ts)), and the session refuses to build its tools on any
other object ([`admin/agent.ts`](src/slack/admin/agent.ts)).

**Nothing here is one gate's.** A soul, a tool description or a card says what the
installed `options` say: the admin channel, the default deadline, the default context
scope. The specs' gate ([`test/helpers/gate.ts`](test/helpers/gate.ts)) has defaults
unlike the usual ones, so that text written for another gate fails.

**A built-in cannot be rewritten from Slack.** Its session withholds the `definition_*`
tools that change a soul, its skills or its servers
([`session.ts`](src/slack/session.ts)), because the admin reads text other agents wrote.
`addToSoul` is the gate's code, and goes after the soul rather than in place of it.

**Configuration is read when it is needed, never at import.** The Durable Object classes
are constructed by the runtime, so they read `builtinsConfig()`, which `slackBuiltins`
fills as the entry module loads. `src/` never reads the ambient `env`: a class has its
own, and passes on what a helper needs.

---

## The test kit is public

[`src/slack/testing/`](src/slack/testing/index.ts) is published, because every gate's
specs need it, `slack-gate`'s and those `create-dynamicagents` writes among them. Its
exports are an API like the rest, and the scripted model's words (`tool:`, `ask:`,
`boom`) are part of it.

A gate's test Worker imports the kit for its classes, and `cloudflare:test` loads that
Worker, so nothing in the kit imports `cloudflare:test` at the top of a module: in that
cycle, whichever came second would be read before it had run.

---

## Peers and releases

Every package a gate also uses is a `peerDependency`, held inside one minor while it is
0.x. Two copies of `agents`, or of gates-core, would each keep their own state, and a
type from one is not a type from the other. The `devDependency` is what this repository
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
