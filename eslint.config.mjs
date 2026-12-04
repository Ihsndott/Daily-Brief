import nextVitals from "eslint-config-next/core-web-vitals";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  globalIgnores([".next/**", ".recovery/**", ".tmp-*", "coverage/**", "test-results/**"]),
  {
    rules: {
      // Keep original editorial image markup and external font stylesheets.
      "@next/next/no-img-element": "off",
      "@next/next/no-page-custom-font": "off",
    },
  },
]);
