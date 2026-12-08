import { describe, expect, it } from 'vitest'

import { summarizePropagation } from '@inbound/mcp/views/propagation/propagation-summary'

import type { BandActivity } from '@domain/band-activity'
import type { BandConditions } from '@domain/band-conditions'

const SOME_BAND_CONDITIONS: BandConditions = {
  source: 'HamQSL',
  updated: '04 Dec 2026 1200 GMT',
  solar: {
    solarFlux: 152,
    sunspots: 118,
    aIndex: 7,
    kIndex: 2,
    xray: 'C1.4',
    solarWind: 412.5,
    magneticField: -3.2,
    protonFlux: 1200,
    electronFlux: 3400,
    aurora: 5
  },
  geomagneticField: 'Quiet',
  signalNoise: 'S1-S2',
  hf: [{ bands: '30m-20m', day: 'Good', night: 'Fair' }],
  vhf: [
    { phenomenon: 'Aurora', location: 'northern_hemi', status: 'Band Closed' }
  ]
}

const SOME_BAND_ACTIVITY: BandActivity = {
  source: 'PSKReporter',
  updated: '2026-12-04T12:30:00.000Z',
  windowMinutes: 15,
  area: { grid: 'FN31', radiusMiles: 300 },
  feed: 'connected',
  listeningSince: '2026-12-04T12:00:00.000Z',
  receivers: 12,
  bands: ['40m', '20m'],
  continents: ['NA', 'EU'],
  cells: [
    {
      band: '20m',
      continent: 'EU',
      reports: 40,
      stations: 9,
      strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: 4 },
      lastHeard: '2026-12-04T12:29:00.000Z'
    }
  ]
}

const BAND_ACTIVITY_WITHOUT_A_GRID: BandActivity = {
  ...SOME_BAND_ACTIVITY,
  area: null
}

describe('summarizePropagation (characterization)', () => {
  describe('with band conditions and band activity', () => {
    it('gives the conditions, a blank line, then the activity', () => {
      const propagation = {
        conditions: SOME_BAND_CONDITIONS,
        activity: SOME_BAND_ACTIVITY
      }

      const summary = summarizePropagation(propagation)

      expect(summary.split('\n')).toStrictEqual([
        'Band conditions from HamQSL, updated 04 Dec 2026 1200 GMT',
        'SFI 152, SN 118, A 7, K 2, X-ray C1.4, solar wind 412.5 km/s, Bz -3.2 nT',
        'Geomagnetic field: Quiet; noise: S1-S2',
        '',
        'HF:',
        '30m-20m: day Good, night Fair',
        '',
        'VHF:',
        'Aurora (northern_hemi): Band Closed',
        '',
        "Signals heard by 12 PSKReporter receivers within 300 miles of grid FN31, over the last 15 minutes, by band and the sender's continent.",
        'Listening since 12:00 UTC.',
        '20m: EU 9 stations (strongest DL1ABC +4 dB)',
        'Nothing heard on 40m.'
      ])
    })
  })

  describe('with band activity that has no grid', () => {
    it('ends with the note that there is no grid', () => {
      const propagation = {
        conditions: SOME_BAND_CONDITIONS,
        activity: BAND_ACTIVITY_WITHOUT_A_GRID
      }

      const summary = summarizePropagation(propagation)

      expect(summary.split('\n').slice(9)).toStrictEqual([
        '',
        "No band activity: the station has no Maidenhead grid, so there's nowhere to listen from. Set one with set_station."
      ])
    })
  })
})
