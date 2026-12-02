import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      'performance/**',
      '.features-gen/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ...playwright.configs['flat/recommended'],
    files: ['tests/**/*.ts'],
  },
  {
    files: ['tests/**/*.ts'],
    rules: {
      // Page-object assertion helpers are named expect*(), e.g. loginPage.expectError()
      'playwright/expect-expect': ['error', { assertFunctionPatterns: ['^expect[A-Z]'] }],
      'playwright/no-wait-for-timeout': 'error',
    },
  },
  {
    // In BDD, step definitions *are* the test body: expect() is legitimate there.
    files: ['tests/bdd/steps/**/*.ts'],
    rules: { 'playwright/no-standalone-expect': 'off' },
  },
);
