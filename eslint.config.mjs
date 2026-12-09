import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  // React Compiler rules (eslint-plugin-react-hooks 7) as warnings: they mark
  // code the compiler could not optimise, not bugs, and the compiler is off.
  // Back to errors when it is switched on for this app (Stage 4.4 of the
  // upgrade plan, docs/NEXTJS-16-UPGRADE-PLAN.md in the bkone repo).
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/error-boundaries": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/config": "warn",
      "react-hooks/gating": "warn",
    },
  },
  // CommonJS config files and Node scripts load modules with require()
  {
    files: [
      "next.config.js",
      "postcss.config.js",
      "tailwind.config.js",
      "scripts/**/*.js",
    ],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-a/**",
      ".next-b/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
