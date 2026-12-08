import { describe, expect, it } from 'vitest'

import { summarizeBandConditions } from '@inbound/mcp/band-conditions/band-conditions-summary'

import type {
  BandConditions,
  HF_BandCondition,
  SolarIndices,
  VHF_Condition
} from '@domain/band-conditions'

const SOME_SOLAR_INDICES: SolarIndices = {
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
}

const NO_SOLAR_INDICES: SolarIndices = {
  solarFlux: null,
  sunspots: null,
  aIndex: null,
  kIndex: null,
  xray: null,
  solarWind: null,
  magneticField: null,
  protonFlux: null,
  electronFlux: null,
  aurora: null
}

const ZERO_SOLAR_INDICES: SolarIndices = {
  solarFlux: 0,
  sunspots: 0,
  aIndex: 0,
  kIndex: 0,
  xray: '',
  solarWind: 0,
  magneticField: 0,
  protonFlux: 0,
  electronFlux: 0,
  aurora: 0
}

const AN_HF_CONDITION: HF_BandCondition = {
  bands: '80m-40m',
  day: 'Fair',
  night: 'Good'
}

const ANOTHER_HF_CONDITION: HF_BandCondition = {
  bands: '30m-20m',
  day: 'Good',
  night: 'Fair'
}

const A_THIRD_HF_CONDITION: HF_BandCondition = {
  bands: '17m-15m',
  day: 'Poor',
  night: 'Unknown'
}

const A_VHF_CONDITION: VHF_Condition = {
  phenomenon: 'Aurora',
  location: 'northern_hemi',
  status: 'Band Closed'
}

const ANOTHER_VHF_CONDITION: VHF_Condition = {
  phenomenon: 'E-Skip',
  location: 'europe',
  status: '50MHz ES'
}

const A_THIRD_VHF_CONDITION: VHF_Condition = {
  phenomenon: 'E-Skip',
  location: 'north_america',
  status: 'Band Closed'
}

const SOME_BAND_CONDITIONS: BandConditions = {
  source: 'HamQSL',
  updated: '04 Dec 2026 1200 GMT',
  solar: SOME_SOLAR_INDICES,
  geomagneticField: 'Quiet',
  signalNoise: 'S1-S2',
  hf: [AN_HF_CONDITION],
  vhf: [A_VHF_CONDITION]
}

describe('summarizeBandConditions (characterization)', () => {
  describe('with every value present, one HF band and one VHF condition', () => {
    it('returns every line of the summary', () => {
      const summary = summarizeBandConditions(SOME_BAND_CONDITIONS)

      expect(summary.split('\n')).toStrictEqual([
        'Band conditions from HamQSL, updated 04 Dec 2026 1200 GMT',
        'SFI 152, SN 118, A 7, K 2, X-ray C1.4, solar wind 412.5 km/s, Bz -3.2 nT',
        'Geomagnetic field: Quiet; noise: S1-S2',
        '',
        'HF:',
        '80m-40m: day Fair, night Good',
        '',
        'VHF:',
        'Aurora (northern_hemi): Band Closed'
      ])
    })
  })

  describe('with no update time', () => {
    it('shows n/a for the update time', () => {
      const conditions = { ...SOME_BAND_CONDITIONS, updated: null }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n')[0]).toBe(
        'Band conditions from HamQSL, updated n/a'
      )
    })
  })

  describe('with no solar indices', () => {
    it('shows n/a for each index', () => {
      const conditions = { ...SOME_BAND_CONDITIONS, solar: NO_SOLAR_INDICES }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n')[1]).toBe(
        'SFI n/a, SN n/a, A n/a, K n/a, X-ray n/a, solar wind n/a km/s, Bz n/a nT'
      )
    })
  })

  describe('with solar indices of zero and an empty X-ray class', () => {
    it('shows the zeros and the empty class', () => {
      const conditions = { ...SOME_BAND_CONDITIONS, solar: ZERO_SOLAR_INDICES }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n')[1]).toBe(
        'SFI 0, SN 0, A 0, K 0, X-ray , solar wind 0 km/s, Bz 0 nT'
      )
    })
  })

  describe('without a geomagnetic field or noise', () => {
    it('shows n/a for both', () => {
      const conditions = {
        ...SOME_BAND_CONDITIONS,
        geomagneticField: null,
        signalNoise: null
      }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n')[2]).toBe('Geomagnetic field: n/a; noise: n/a')
    })
  })

  describe('with empty source, field and noise strings', () => {
    it('shows them empty rather than n/a', () => {
      const conditions = {
        ...SOME_BAND_CONDITIONS,
        source: '',
        updated: '',
        geomagneticField: '',
        signalNoise: ''
      }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n').slice(0, 3)).toStrictEqual([
        'Band conditions from , updated ',
        'SFI 152, SN 118, A 7, K 2, X-ray C1.4, solar wind 412.5 km/s, Bz -3.2 nT',
        'Geomagnetic field: ; noise: '
      ])
    })
  })

  describe('with no HF bands or VHF conditions', () => {
    it('ends with the HF and VHF headings alone', () => {
      const conditions = { ...SOME_BAND_CONDITIONS, hf: [], vhf: [] }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n').slice(3)).toStrictEqual([
        '',
        'HF:',
        '',
        'VHF:'
      ])
    })
  })

  describe('with three HF bands and three VHF conditions', () => {
    it('lists each in the order given', () => {
      const conditions = {
        ...SOME_BAND_CONDITIONS,
        hf: [AN_HF_CONDITION, ANOTHER_HF_CONDITION, A_THIRD_HF_CONDITION],
        vhf: [A_VHF_CONDITION, ANOTHER_VHF_CONDITION, A_THIRD_VHF_CONDITION]
      }

      const summary = summarizeBandConditions(conditions)

      expect(summary.split('\n').slice(3)).toStrictEqual([
        '',
        'HF:',
        '80m-40m: day Fair, night Good',
        '30m-20m: day Good, night Fair',
        '17m-15m: day Poor, night Unknown',
        '',
        'VHF:',
        'Aurora (northern_hemi): Band Closed',
        'E-Skip (europe): 50MHz ES',
        'E-Skip (north_america): Band Closed'
      ])
    })
  })
})
