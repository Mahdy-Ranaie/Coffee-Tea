import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import jsdoc from "eslint-plugin-jsdoc";
import tsdoc from "./tsdoc.json" with { type: "json" };

const projectTags = tsdoc.tagDefinitions.map(({ tagName }) => tagName.slice(1));

const documentationContexts = [
  "TSInterfaceDeclaration",
  "TSMethodSignature",
  "TSEnumDeclaration",
  "ClassDeclaration",
  "MethodDefinition[kind='method']",
  "ExportNamedDeclaration > TSTypeAliasDeclaration",
];

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.cjs"],
    plugins: { jsdoc },
    settings: { jsdoc: { mode: "typescript", tagNamePreference: { typeParam: "typeParam" } } },
    rules: {
      "jsdoc/check-tag-names": [
        "error",
        {
          definedTags: ["remarks", ...projectTags],
          inlineTags: ["link", "linkcode", "linkplain", "tutorial", "inheritDoc"],
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "jsdoc/check-param-names": "error",
      "jsdoc/require-jsdoc": [
        "error",
        {
          contexts: documentationContexts,
          enableFixer: false,
          require: { FunctionDeclaration: false },
        },
      ],
      "jsdoc/require-description": [
        "error",
        { contexts: documentationContexts, exemptedBy: ["inheritDoc"] },
      ],
    },
  },
  { files: ["scripts/**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  globalIgnores([
    ".next/**",
    ".cache/**",
    "data/runtime/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "docs/api-reference/**",
    "next-env.d.ts",
  ]),
]);
