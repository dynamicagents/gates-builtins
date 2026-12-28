/**
 * What the devkit checkers read here, a section per checker. The checkers are
 * the `@dynamicagents/devkit` devDependency; its README is the home of every
 * key below. This file is only what is this repository's.
 */
export default {
  references: {
    scan: ["src", "test"],
    loose: ["README.md", "AGENTS.md", "wrangler.jsonc"]
  },

  exports: {
    /**
     * What a gate's specs drive its built-ins with. Subpaths of their own precisely
     * so they cannot enter a runtime graph.
     */
    realmExempt: ["./shared/testing", "./slack/testing"],

    // One subpath per adapter, beside what they share, and no barrel, so a gate's
    // bundle holds nothing of an adapter it does not run.
    forbidRootExport: true
  }
};
