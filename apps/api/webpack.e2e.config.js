const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

/**
 * The e2e-only bundle (`nx run api:build-e2e`), separate from the normal API build so production
 * never contains the fake sign-in. Used only by the `web-e2e` stack:
 * - `main.js`: the API with Google pointed at the fake provider, after migrations and the seed;
 * - `fake-google.js`: the fake Google itself.
 * See `e2e/README.md`.
 */
module.exports = {
  output: {
    path: join(__dirname, '../../dist/apps/api-e2e'),
    clean: true,
    devtoolModuleFilenameTemplate: '[absolute-resource-path]',
  },
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './e2e/main.ts',
      additionalEntryPoints: [{ entryName: 'fake-google', entryPath: './e2e/fake-google.ts' }],
      tsConfig: './tsconfig.e2e.json',
      assets: [{ input: 'libs/api/db/migrations', glob: '**/*', output: 'migrations' }],
      optimization: false,
      outputHashing: 'none',
      sourceMap: true,
    }),
  ],
};
