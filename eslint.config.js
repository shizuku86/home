import { tanstackConfig } from '@tanstack/eslint-config'

export default [
  ...tanstackConfig,
  {
    ignores: [
      '**/dist/**',
      '**/.wrangler/**',
      '**/routeTree.gen.ts',
      'apps/*/src/text/*.gen.ts',
      'apps/shared/text/*.gen.ts',
      '**/worker-configuration.d.ts',
      'apps/windows/target/**',
      'apps/windows/app/gen/**',
      'crates/target/**',
      'apps/ios/Generated/**',
      // A plain page of the Windows app, outside the TypeScript projects.
      'apps/windows/app/overlay/**',
      'eslint.config.js',
      'prettier.config.js',
    ],
  },
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'pnpm/json-enforce-catalog': 'off',
    },
  },
]
