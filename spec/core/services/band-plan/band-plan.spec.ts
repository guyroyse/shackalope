import { describe, expect, it } from 'vitest'

import { bandFor } from '@services/band-plan/band-plan'

const BAND_EDGES = [
  { band: '2200m', low: 0.1357, high: 0.1378, below: 0.1356, above: 0.1379 },
  { band: '630m', low: 0.472, high: 0.479, below: 0.4719, above: 0.4791 },
  { band: '160m', low: 1.8, high: 2.0, below: 1.7999, above: 2.0001 },
  { band: '80m', low: 3.5, high: 4.0, below: 3.4999, above: 4.0001 },
  { band: '60m', low: 5.3305, high: 5.4065, below: 5.3304, above: 5.4066 },
  { band: '40m', low: 7.0, high: 7.3, below: 6.9999, above: 7.3001 },
  { band: '30m', low: 10.1, high: 10.15, below: 10.0999, above: 10.1501 },
  { band: '20m', low: 14.0, high: 14.35, below: 13.9999, above: 14.3501 },
  { band: '17m', low: 18.068, high: 18.168, below: 18.0679, above: 18.1681 },
  { band: '15m', low: 21.0, high: 21.45, below: 20.9999, above: 21.4501 },
  { band: '12m', low: 24.89, high: 24.99, below: 24.8899, above: 24.9901 },
  { band: '10m', low: 28.0, high: 29.7, below: 27.9999, above: 29.7001 },
  { band: '6m', low: 50, high: 54, below: 49.9999, above: 54.0001 },
  { band: '2m', low: 144, high: 148, below: 143.9999, above: 148.0001 },
  { band: '1.25m', low: 222, high: 225, below: 221.9999, above: 225.0001 },
  { band: '70cm', low: 420, high: 450, below: 419.9999, above: 450.0001 },
  { band: '33cm', low: 902, high: 928, below: 901.9999, above: 928.0001 },
  { band: '23cm', low: 1240, high: 1300, below: 1239.9999, above: 1300.0001 }
]

describe('bandFor', () => {
  describe('with a frequency at the lower edge of a band', () => {
    it.each(BAND_EDGES)('returns $band for $low MHz', ({ band, low }) => {
      const name = bandFor(low)

      expect(name).toBe(band)
    })
  })

  describe('with a frequency at the upper edge of a band', () => {
    it.each(BAND_EDGES)('returns $band for $high MHz', ({ band, high }) => {
      const name = bandFor(high)

      expect(name).toBe(band)
    })
  })

  describe('with a frequency just below a band', () => {
    it.each(BAND_EDGES)('returns null for $below MHz', ({ below }) => {
      const name = bandFor(below)

      expect(name).toBeNull()
    })
  })

  describe('with a frequency just above a band', () => {
    it.each(BAND_EDGES)('returns null for $above MHz', ({ above }) => {
      const name = bandFor(above)

      expect(name).toBeNull()
    })
  })

  describe('with a frequency inside a band', () => {
    it.each([
      { megahertz: 14.074, band: '20m' },
      { megahertz: 1296, band: '23cm' }
    ])('returns $band for $megahertz MHz', ({ megahertz, band }) => {
      const name = bandFor(megahertz)

      expect(name).toBe(band)
    })
  })

  describe('with a frequency in 4m, which the US does not allocate', () => {
    it('returns null', () => {
      const name = bandFor(70.2)

      expect(name).toBeNull()
    })
  })

  describe('with a frequency outside every band', () => {
    it.each([
      { megahertz: 0 },
      { megahertz: -14.074 },
      { megahertz: 2400 },
      { megahertz: NaN },
      { megahertz: Infinity },
      { megahertz: -Infinity }
    ])('returns null for $megahertz MHz', ({ megahertz }) => {
      const name = bandFor(megahertz)

      expect(name).toBeNull()
    })
  })
})
