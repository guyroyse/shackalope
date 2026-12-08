import { describe, expect, it } from 'vitest'

import { Station } from '@domain/station'
import { describeStation } from '@inbound/mcp/station/station-description'

describe('describeStation', () => {
  describe('with only a callsign', () => {
    it('names the station', () => {
      const station = Station.fromJSON({ callsign: 'K1ABC' })

      const description = describeStation(station)

      expect(description).toBe('Station K1ABC')
    })
  })

  describe('with one detail', () => {
    it.each([
      {
        record: { callsign: 'K1ABC', operatorName: 'Hiram' },
        expected: 'Station K1ABC: Hiram',
        why: 'an operator name'
      },
      {
        record: { callsign: 'K1ABC', qth: 'Newington CT' },
        expected: 'Station K1ABC: Newington CT',
        why: 'a QTH'
      },
      {
        record: { callsign: 'K1ABC', grid: 'FN31pr' },
        expected: 'Station K1ABC: grid FN31pr',
        why: 'a grid'
      }
    ])('adds it when it is $why', ({ record, expected }) => {
      const station = Station.fromJSON(record)

      const description = describeStation(station)

      expect(description).toBe(expected)
    })
  })

  describe('with two details', () => {
    it.each([
      {
        record: {
          callsign: 'K1ABC',
          operatorName: 'Hiram',
          qth: 'Newington CT'
        },
        expected: 'Station K1ABC: Hiram, Newington CT',
        why: 'no grid'
      },
      {
        record: { callsign: 'K1ABC', operatorName: 'Hiram', grid: 'FN31pr' },
        expected: 'Station K1ABC: Hiram, grid FN31pr',
        why: 'no QTH'
      },
      {
        record: { callsign: 'K1ABC', qth: 'Newington CT', grid: 'FN31pr' },
        expected: 'Station K1ABC: Newington CT, grid FN31pr',
        why: 'no operator name'
      }
    ])('joins them with commas when it has $why', ({ record, expected }) => {
      const station = Station.fromJSON(record)

      const description = describeStation(station)

      expect(description).toBe(expected)
    })
  })

  describe('with every detail', () => {
    it('joins them with commas in order', () => {
      const station = Station.fromJSON({
        callsign: 'K1ABC',
        operatorName: 'Hiram',
        qth: 'Newington CT',
        grid: 'FN31pr'
      })

      const description = describeStation(station)

      expect(description).toBe(
        'Station K1ABC: Hiram, Newington CT, grid FN31pr'
      )
    })
  })
})
