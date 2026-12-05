import { defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

const ROOT = import.meta.dirname
const ALL_SPECS = 'spec/**/*.spec.ts'

/* reuses the Vite config for its path aliases; the unit check narrows the
   run to one spec through UNIT_SPEC, so only that unit's spec counts */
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
        reporter: ['text'],
        thresholds: { 100: true }
      }
    }
  })
)
