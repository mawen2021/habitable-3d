import js from "@eslint/js";
export default [
  js.configs.recommended,
  {
    files: ["**/*.mjs"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module",
      globals: { console: "readonly", process: "readonly", structuredClone: "readonly", URL: "readonly" } },
    rules: { "eqeqeq": "error", "no-var": "error", "prefer-const": "error" }
  }
];
