import baseConfig, { testBoundaries } from '../../eslint.config.mjs';

export default [
  ...baseConfig,
  {
    // The e2e-only bundle (`api:build-e2e`, see `e2e/README.md`) is test code that never reaches
    // the production build, so it may use `type:testing` libraries like spec files do.
    files: ['e2e/**/*.ts'],
    rules: { '@nx/enforce-module-boundaries': testBoundaries },
  },
];
