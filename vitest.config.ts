import { defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

const ROOT = import.meta.dirname
const ALL_SPECS = 'spec/**/*.spec.ts'

/* the same files Stryker mutates (see stryker.config.mjs) */
const HEXAGON_SOURCES = [
  'src/core/**/*.ts',
  'src/inbound/**/*.ts',
  'src/outbound/**/*.ts',
  'src/views/uris.ts'
]

/* reuses the Vite config for its path aliases; the unit check narrows the
   run to one spec through UNIT_SPEC, so only that unit's spec counts;
   coverage writes only an HTML report here, and the check adds the
   terminal table and the 100% thresholds */
export default mergeConfig(
  viteConfig,
  defineConfig({
    root: ROOT,
    test: {
      root: ROOT,
      include: [process.env.UNIT_SPEC ?? ALL_SPECS],
      passWithNoTests: true,
      coverage: {
        provider: 'v8',
        include: HEXAGON_SOURCES,
        reporter: ['html']
      }
    }
  })
)
