import tseslint from "typescript-eslint";

const LINTED_FILES = ["src/**/*.ts", "test/**/*.ts"];

/**
 * The boundary inside this package. What every gate's built-ins share knows no
 * adapter: a platform's type or rule reaching it would be every later adapter's too.
 */
const SHARED_MESSAGE =
  "src/shared is every adapter's: reach what one adapter differs in through " +
  "BuiltinsAdapter (src/shared/adapter.ts), never by importing it.";

export default tseslint.config(
  {
    extends: [...tseslint.configs.recommended],
    files: LINTED_FILES,
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_"
        }
      ]
    }
  },
  {
    files: ["src/shared/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@dynamicagents/gates-adapters",
                "@dynamicagents/gates-adapters/*",
                "**/slack/**"
              ],
              message: SHARED_MESSAGE
            }
          ]
        }
      ]
    }
  },
  {
    // Type-aware pass: enables @deprecated detection without switching the
    // whole config to recommendedTypeChecked and its stricter rule set.
    files: LINTED_FILES,
    plugins: { "@typescript-eslint": tseslint.plugin },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "@typescript-eslint/no-deprecated": "error"
    }
  },
  {
    ignores: [
      "dist/",
      "node_modules/",
      ".wrangler/",
      "worker-configuration.d.ts"
    ]
  }
);
