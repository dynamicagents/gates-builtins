import { env, exports } from "cloudflare:workers";
import type { SlackBuiltinsEnv } from "../../src/slack/index.js";

/**
 * The pool's `env`, typed with the bindings the specs use. The package's ambient
 * `Env` is generated empty on purpose (see `tsconfig.json`), so a stray
 * `env.AI` in `src/` fails to typecheck; specs read bindings through this instead
 * of widening that type for everyone.
 */
export const testEnv = env as unknown as SlackBuiltinsEnv;

/** The host Worker (`test/worker.ts`), as a visitor reaches it. */
export const gateWorker = (exports as unknown as { default: Fetcher }).default;
