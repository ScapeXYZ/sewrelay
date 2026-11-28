import { defineConfig, globalIgnores } from "eslint/config";
import parser from "@typescript-eslint/parser";

export default defineConfig([
  globalIgnores([".next/**", "dist/**", "next-env.d.ts"]),
  {
    files: ["**/*.{ts,tsx,mjs}"],
    rules: { eqeqeq: "error", "no-debugger": "error", "no-unreachable": "error" },
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser },
  },
]);
