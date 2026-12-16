import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";
import globals from "globals";
import security from "eslint-plugin-security";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "demo/promo.cjs", // shared promo renderer, vendored as-is
      "demo/build",
      "node_modules",
      "src/wasm",
      "vtracer-wasm/target",
      "vtracer-wasm/pkg",
      ".claude",
      "claude-arsenal",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  security.configs.recommended,
  {
    rules: {
      // Off: flags every `buf[i]` and `table[key]`, which is nearly all the
      // pixel-buffer indexing in the quantiser and tweak panel (40+ hits, all
      // numeric indices or typed keys). The rest of eslint-plugin-security
      // stays on, at error level.
      "security/detect-object-injection": "off",
      "security/detect-unsafe-regex": "error",
      "security/detect-non-literal-regexp": "error",
      "security/detect-non-literal-fs-filename": "error",
      "security/detect-eval-with-expression": "error",
      "security/detect-child-process": "error",
      "security/detect-buffer-noassert": "error",
      "security/detect-new-buffer": "error",
      "security/detect-pseudoRandomBytes": "error",
      "security/detect-possible-timing-attacks": "error",
      "security/detect-disable-mustache-escape": "error",
      "security/detect-no-csrf-before-method-override": "error",
      "security/detect-non-literal-require": "error",
      "security/detect-bidi-characters": "error",
    },
  },
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.es2022 },
    },
  },
  {
    files: ["tests/**", "**/*.test.ts", "**/*.test.tsx", "vite.config.ts", "scripts/**"],
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      // Tests and build-time scripts (icon/OG generation) read and write files by computed path; the rule targets shipped code.
      "security/detect-non-literal-fs-filename": "off",
    },
  },
  prettier,
);
