import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import prettier from "eslint-config-prettier/flat";
import { themeOnlyDraws } from "./tools/lint/theme-only-draws.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  {
    files: ["src/themes/**/*.{js,jsx}"],
    ignores: ["**/*.test.js"],
    plugins: { themes: { rules: { "only-draws": themeOnlyDraws } } },
    rules: { "themes/only-draws": "error" },
  },
  // Must come last: turns off stylistic rules that conflict with Prettier.
  prettier,
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts"]),
]);

export default eslintConfig;
