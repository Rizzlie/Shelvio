import { defineConfig } from 'vitest/config';

/** Unit tests of the e2e stack's own safety rules; the Playwright specs in `src/` run in the stack. */
export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/web-e2e',
  test: {
    name: 'web-e2e',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['environment/**/*.spec.mjs'],
    reporters: ['default'],
  },
}));
