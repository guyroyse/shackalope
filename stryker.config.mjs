/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.ts' },
  mutate: [
    'src/core/**/*.ts',
    'src/inbound/**/*.ts',
    'src/outbound/**/*.ts',
    'src/views/uris.ts'
  ],
  reporters: ['clear-text', 'progress'],
  thresholds: { high: 100, low: 100, break: 100 },
  tempDirName: '.stryker-tmp',

  /* Stryker rewrites the tsconfig's extends and references with the
     TypeScript API, which TypeScript 7 doesn't have; ours has neither, so
     naming a file that doesn't exist skips the rewrite */
  tsconfigFile: 'no-tsconfig-rewrite.json'
}
