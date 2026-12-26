import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fixupPluginRules } from '@eslint/compat';
import { includeIgnoreFile } from '@eslint/config-helpers';
import pluginJs from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import vitest from '@vitest/eslint-plugin';
import eslintConfigPrettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import pluginPromise from 'eslint-plugin-promise';
import pluginReact from 'eslint-plugin-react';
import reactCompiler from 'eslint-plugin-react-compiler';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import * as regexpPlugin from 'eslint-plugin-regexp';
import pluginSecurity from 'eslint-plugin-security';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import eslintPluginUnicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tsEslint from 'typescript-eslint';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const gitignorePath = path.resolve(__dirname, '.gitignore');
const fixedPluginReact = fixupPluginRules(pluginReact);

/**
@type {import('eslint').Linter.Config[]}
*/
export default [
  {
    languageOptions: {
      parserOptions: {
        // There is a major issue with TS + ESLint + Monorepo
        // And we faced it as well https://github.com/typescript-eslint/typescript-eslint/issues/1192
        // However, using this "projectService" resolved it for us
        // More details on "projectService": https://typescript-eslint.io/blog/announcing-typescript-eslint-v8-beta#project-service
        projectService: true,
      },
    },
  },
  includeIgnoreFile(gitignorePath),
  pluginJs.configs.recommended,
  ...tsEslint.configs.strictTypeChecked.map((config) => ({
    files: ['**/*.{ts,tsx}'],
    ...config,
  })),
  pluginPromise.configs['flat/recommended'],
  eslintPluginUnicorn.configs.recommended,
  regexpPlugin.configs['flat/recommended'],
  {
    name: 'Custom rules for all the code',
    plugins: {
      'simple-import-sort': simpleImportSort,
      '@typescript-eslint': tsEslint.plugin,
    },
    rules: {
      'simple-import-sort/exports': 'error',
      'simple-import-sort/imports': [
        'error',
        {
          groups: [
            // Node.js builtins.
            [
              `^(${builtinModules.map((moduleName) => `node:${moduleName}`).join('|')})(/|$)`,
            ],
            // External libs (excluding @koreni).
            [
              String.raw`^@(?!koreni)(\w|.)[^./]`,
              String.raw`^(?!@koreni)(\w|.)[^./]`,
            ],
            // Internal libs: Root-alias imports (@/) and workspace packages (@koreni).
            ['^@koreni', String.raw`^@\/(\w|.)[^./]`],
            // Same scope imports
            [
              String.raw`^\.\.(?!/?$)`, // Parent imports. Put `..` last.
              String.raw`^\.\./?$`,
            ],
            // Other relative imports. Put same-folder imports and `.` last.
            [
              String.raw`^\./(?=.*/)(?!/?$)`,
              String.raw`^\.(?!/?$)`,
              String.raw`^\./?$`,
            ],
            // Style imports.
            [String.raw`^.+\.s?css$`],
            // Image imports.
            [String.raw`^.+\.svg|png|jpg$`],
          ],
        },
      ],
      'no-console': 'warn',

      'unicorn/name-replacements': [
        'error',
        {
          allowList: {
            generateStaticParams: true,
          },
        },
      ],
      'unicorn/max-nested-calls': ['error', { max: 5 }],
      'unicorn/no-null': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' },
      ],
      'max-lines': [
        'warn',
        {
          max: 300,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      'unicorn/no-top-level-assignment-in-function': 'off',
      'unicorn/filename-case': ['error', { checkDirectories: false }],
      'unicorn/prefer-dom-node-html-methods': 'off',
    },
  },
  {
    files: [
      '.agents/skills/*/scripts/**/*.mjs',
      'src/dockerize-typesense/**/*.{js,mjs,cjs,ts}',
      'src/populate-typesense/**/*.{js,mjs,cjs,ts}',
      'src/shared/**/*.{js,mjs,cjs,ts}',
      'next.config.ts',
      'vitest.config.ts',
      'vitest.setup.ts',
      'src/server/**/*.{js,mjs,cjs,ts}',
    ],
    ...pluginSecurity.configs.recommended,
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        // There is a major issue with TS + ESLint + Monorepo
        // And we faced it as well https://github.com/typescript-eslint/typescript-eslint/issues/1192
        // However, using this "projectService" resolved it for us
        // More details on "projectService": https://typescript-eslint.io/blog/announcing-typescript-eslint-v8-beta#project-service
        projectService: true,
      },
    },
    name: 'NodeJS only',
    rules: {
      // '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['src/{app,shared}/**/*.{js,jsx,mjs,ts,tsx}'],
    name: 'Next.js and shared code imports',
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: String.raw`^(?:@/|(?:\.\./)+)server(?:$|/(?!src/schemas/project-create$))`,
              allowTypeImports: true,
              message:
                'Use a browser-safe contract module for shared runtime code.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{jsx,tsx}'],
    name: 'NextJS + React code',
    ...pluginReact.configs.flat.recommended,
    ...pluginReact.configs.flat['jsx-runtime'],
    ...jsxA11y.flatConfigs.recommended,
    languageOptions: {
      ...pluginReact.configs.flat.recommended.languageOptions,
      ...jsxA11y.flatConfigs.recommended.languageOptions,
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
        // There is a major issue with TS + ESLint + Monorepo
        // And we faced it as well https://github.com/typescript-eslint/typescript-eslint/issues/1192
        // However, using this "projectService" resolved it for us
        // More details on "projectService": https://typescript-eslint.io/blog/announcing-typescript-eslint-v8-beta#project-service
        projectService: true,
      },
    },
    plugins: {
      '@next/next': nextPlugin,
      'jsx-a11y': jsxA11y,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      ...pluginReact.configs.flat.recommended.plugins,
      ...pluginReact.configs.flat['jsx-runtime'].plugins,
      ...jsxA11y.flatConfigs.recommended.plugins,
      react: fixedPluginReact,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      ...pluginReact.configs.flat.recommended.rules,
      ...pluginReact.configs.flat['jsx-runtime'].rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      'react/prop-types': 'off',
      'unicorn/name-replacements': [
        'error',
        {
          allowList: {
            generateStaticParams: true,
          },
        },
      ],
      'react-compiler/react-compiler': 'error',
    },
    settings: {
      'jsx-a11y': {
        attributes: {
          for: ['htmlFor', 'for'],
        },
      },
      next: {
        rootDir: `.`,
      },
      react: {
        version: 'detect',
      },
    },
  },
  reactCompiler.configs.recommended,
  {
    files: ['**/page.tsx', '**/layout.tsx'],
    name: 'NextJS page file',
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['**/*.{test,spec}.{ts,tsx}', '**/__mocks__/**'],
    languageOptions: {
      parserOptions: {
        // There is a major issue with TS + ESLint + Monorepo
        // And we faced it as well https://github.com/typescript-eslint/typescript-eslint/issues/1192
        // However, using this "projectService" resolved it for us
        // More details on "projectService": https://typescript-eslint.io/blog/announcing-typescript-eslint-v8-beta#project-service
        projectService: true,
      },
    },
    name: 'Tests only',
    plugins: {
      vitest,
    },
    rules: {
      ...vitest.configs.recommended.rules,
      'max-lines': 'off',
      '@next/next/no-img-element': 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
      'jsx-a11y/heading-has-content': 'off',
      'unicorn/no-global-object-property-assignment': 'off',
      'unicorn/no-useless-undefined': 'off',
      'unicorn/filename-case': [
        'error',
        { checkDirectories: false, ignore: ['__mocks__'] },
      ],
    },
  },
  {
    files: [
      '.agents/skills/*/scripts/**/*.mjs',
      'src/dockerize-typesense/**/*.ts',
      'src/import/**/*.ts',
      'src/populate-typesense/**/*.ts',
      'src/server/**/*.{js,mjs,cjs,ts}',
      'src/modernize-russian/**/*.ts',
      'src/daily-report/**/*.ts',
      'src/validate-data-contribution/**/*.ts',
    ],
    rules: {
      'no-console': 'off',
      'unicorn/no-process-exit': 'off',
      'unicorn/prefer-top-level-await': 'off',
    },
  },
  {
    files: ['scripts/transform-mentions/**/*.mjs'],
    rules: {
      // Layouts skip CSV columns while preserving their physical positions.
      'unicorn/no-unreadable-array-destructuring': 'off',
    },
  },
  eslintConfigPrettier, // align prettier rules with eslint rules
];
