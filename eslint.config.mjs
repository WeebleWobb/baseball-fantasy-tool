import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactPlugin from "eslint-plugin-react";
import reactHooksPlugin from "eslint-plugin-react-hooks";
import nextPlugin from "@next/eslint-plugin-next";
import jsxA11yPlugin from "eslint-plugin-jsx-a11y";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    plugins: {
      react: reactPlugin,
      "react-hooks": reactHooksPlugin,
      "@next/next": nextPlugin,
      "jsx-a11y": jsxA11yPlugin,
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      // Disable React Compiler strict rules that conflict with valid patterns
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/incompatible-library": "off",
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      // Accessibility: the recommended set catches clickable divs without
      // keyboard support, missing alt text, invalid aria-*, and similar.
      ...jsxA11yPlugin.configs.recommended.rules,
      // Not in the recommended set: interactive elements, including the shadcn
      // Button, must have a text label.
      "jsx-a11y/control-has-associated-label": [
        "error",
        { controlComponents: ["Button"], depth: 3 },
      ],
      // Icon-only buttons render no text, and a tooltip isn't an accessible
      // name, so screen readers announce them as just "button".
      // jsx-a11y/control-has-associated-label misses these because it treats
      // the icon component child as a possible label.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name='Button']:has(JSXAttribute[name.name='size'][value.value=/^icon/]):not(:has(JSXAttribute[name.name='aria-label']))",
          message:
            'Icon-only <Button size="icon"> needs an aria-label (a tooltip is not an accessible name).',
        },
      ],
    },
    settings: {
      react: {
        version: "detect",
      },
    },
  },
  {
    // Schemas must import the jitless-configured `z`, or Zod's eval probe
    // reports CSP violations in the browser (see src/lib/schemas/zod.ts).
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/schemas/zod.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "zod",
              message: "Import { z } from '@/lib/schemas/zod' so jitless mode is set first.",
            },
          ],
          patterns: [
            {
              group: ["zod/*"],
              message: "Import { z } from '@/lib/schemas/zod' so jitless mode is set first.",
            },
          ],
        },
      ],
    },
  },
  {
    // Node.js files
    files: ["server.js", "jest.config.js", "jest.setup.js"],
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
        global: "readonly",
        Headers: "readonly",
        require: "readonly",
        module: "readonly",
        __dirname: "readonly",
      },
    },
  },
  {
    // Ignore auto-generated files
    files: ["next-env.d.ts"],
    rules: {
      "@typescript-eslint/triple-slash-reference": "off",
    },
  },
  {
    ignores: [".next/**", "node_modules/**", "coverage/**"],
  }
);
