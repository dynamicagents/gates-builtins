import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
// The realm-neutral slice: this file runs in Node, and the `/testing` barrel pulls
// in `cloudflare:test`, which fails at load here.
import { TEST_AGENT_PRIVATE_JWK } from "@dynamicagents/agents-core/testing/fixtures";

// A test-only Ed25519 key, so the gate can mint and publish without a secret. Its
// private half is public here on purpose: it signs nothing outside the specs.
const TEST_GATE_JWT_PRIVATE_KEY = JSON.stringify({
  crv: "Ed25519",
  d: "1xgbYpMkLQ7HSsmNt-fKKJq2UFstxDxuzpZ_30tl7bs",
  x: "HozhHMwqLW4u9YAyv3UBLj3tcQrLi9lUA335i3xdFE8",
  kty: "OKP",
  kid: "gw-test-1",
  alg: "EdDSA",
  use: "sig"
});

/**
 * Specs run inside workerd, not Node: the built-ins run in the deploying gate's
 * Worker, so their specs boot the same runtime. `test/worker.ts` is the host
 * Worker that owns the bindings `wrangler.jsonc` declares.
 */
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      // Nothing here needs a remote binding; left unset the pool would open a
      // remote connection per test file.
      remoteBindings: false,
      miniflare: {
        bindings: {
          GATE_JWT_PRIVATE_KEY: TEST_GATE_JWT_PRIVATE_KEY,
          A2A_SIGNING_KEY: JSON.stringify(TEST_AGENT_PRIVATE_JWK),
          SLACK_BOT_TOKEN: "xoxb-test-token",
          SLACK_SIGNING_SECRET: "test-signing-secret"
        },
        // The README has why a gate's specs bind these four.
        durableObjects: {
          AdminIdentity: { className: "TestAdminIdentity", useSQLite: true },
          OnboardingIdentity: {
            className: "TestOnboardingIdentity",
            useSQLite: true
          },
          TEST_ADMIN_SESSION: {
            className: "TestAdminSession",
            useSQLite: true
          },
          TEST_ONBOARDING_SESSION: {
            className: "TestOnboardingSession",
            useSQLite: true
          }
        }
      }
    })
  ],
  test: {
    setupFiles: ["./test/setup.ts"],
    include: ["src/**/*.spec.ts"]
  }
});
