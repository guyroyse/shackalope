import type { Band } from '@domain/band'

type BandEdges = {
  band: Band
  lowMHz: number
  highMHz: number
}

/* US amateur allocations; close enough to label a QSL card anywhere */
const BAND_PLAN: BandEdges[] = [
  { band: '2200m', lowMHz: 0.1357, highMHz: 0.1378 },
  { band: '630m', lowMHz: 0.472, highMHz: 0.479 },
  { band: '160m', lowMHz: 1.8, highMHz: 2.0 },
  { band: '80m', lowMHz: 3.5, highMHz: 4.0 },
  { band: '60m', lowMHz: 5.3305, highMHz: 5.4065 },
  { band: '40m', lowMHz: 7.0, highMHz: 7.3 },
  { band: '30m', lowMHz: 10.1, highMHz: 10.15 },
  { band: '20m', lowMHz: 14.0, highMHz: 14.35 },
  { band: '17m', lowMHz: 18.068, highMHz: 18.168 },
  { band: '15m', lowMHz: 21.0, highMHz: 21.45 },
  { band: '12m', lowMHz: 24.89, highMHz: 24.99 },
  { band: '10m', lowMHz: 28.0, highMHz: 29.7 },
  { band: '6m', lowMHz: 50, highMHz: 54 },
  { band: '2m', lowMHz: 144, highMHz: 148 },
  { band: '1.25m', lowMHz: 222, highMHz: 225 },
  { band: '70cm', lowMHz: 420, highMHz: 450 },
  { band: '33cm', lowMHz: 902, highMHz: 928 },
  { band: '23cm', lowMHz: 1240, highMHz: 1300 }
]

export function bandFor(megahertz: number): Band | null {
  const edges = BAND_PLAN.find(
    ({ lowMHz, highMHz }) => megahertz >= lowMHz && megahertz <= highMHz
  )
  return edges?.band ?? null
}
