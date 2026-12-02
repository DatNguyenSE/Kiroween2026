import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [".next/**", ".next-e2e/**", ".local-shots/**", "node_modules/**", "drizzle/**", "test-results/**", "playwright-report/**", ".local-db/**", ".local-storage/**", ".tmp/**", ".kiro/skills/**", "next-env.d.ts"],
  },
];

export default config;
