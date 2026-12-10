import { describe, expect, it } from 'vitest'

import { summarizeBandActivity } from '@inbound/mcp/band-activity/band-activity-summary'

import type { ActivityCell } from '@domain/band-activity'
import type { BandActivityOutput } from '@inbound/mcp/band-activity/band-activity-schema'

const A_CELL: ActivityCell = {
  band: '20m',
  continent: 'EU',
  reports: 12,
  stations: 5,
  strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -7 },
  lastHeard: '2026-12-04T11:59:00.000Z'
}

const ANOTHER_CELL: ActivityCell = {
  band: '20m',
  continent: 'NA',
  reports: 30,
  stations: 9,
  strongest: { callsign: 'K1ABC', grid: 'FN42', snr: 4 },
  lastHeard: '2026-12-04T11:59:30.000Z'
}

const A_THIRD_CELL: ActivityCell = {
  band: '20m',
  continent: 'AS',
  reports: 1,
  stations: 1,
  strongest: { callsign: 'JA1XYZ', grid: 'PM95', snr: 0 },
  lastHeard: '2026-12-04T11:58:00.000Z'
}

const A_40M_CELL: ActivityCell = {
  band: '40m',
  continent: 'SA',
  reports: 2,
  stations: 2,
  strongest: { callsign: 'PY2XYZ', grid: 'GG66', snr: -15 },
  lastHeard: '2026-12-04T11:57:00.000Z'
}

const HEADING =
  "Signals heard by 7 PSKReporter receivers within 100 miles of grid FN31, over the last 15 minutes, by band and the sender's continent."

const SOME_ACTIVITY: BandActivityOutput = {
  source: 'PSKReporter',
  updated: '2026-12-04T12:00:00.000Z',
  windowMinutes: 15,
  area: { grid: 'FN31', radiusMiles: 100 },
  feed: 'connected',
  listeningSince: '2026-12-04T11:30:00.000Z',
  receivers: 7,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU', 'AF', 'AS', 'OC'],
  cells: [A_CELL]
}

describe('summarizeBandActivity (characterization)', () => {
  describe('without an area', () => {
    it('says the station has no grid', () => {
      const activity: BandActivityOutput = { ...SOME_ACTIVITY, area: null }

      const summary = summarizeBandActivity(activity)

      expect(summary).toBe(
        "No band activity: the station has no Maidenhead grid, so there's nowhere to listen from. Set one with set_station."
      )
    })
  })

  describe('with an area, a connected feed and one band heard', () => {
    it('returns every line of the summary', () => {
      const summary = summarizeBandActivity(SOME_ACTIVITY)

      expect(summary.split('\n')).toStrictEqual([
        HEADING,
        'Listening since 11:30 UTC.',
        '20m: EU 5 stations (strongest DL1ABC -7 dB)',
        'Nothing heard on 40m.'
      ])
    })
  })

  describe('with a feed that is connecting', () => {
    it('says it is connecting', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        feed: 'connecting' as const
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe(
        'Connecting to the PSKReporter feed now.'
      )
    })
  })

  describe('with a feed that is reconnecting', () => {
    it('says it is reconnecting', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        feed: 'reconnecting' as const
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe(
        'Reconnecting to the PSKReporter feed.'
      )
    })
  })

  describe('without a feed', () => {
    it('says how long it has listened', () => {
      const activity: BandActivityOutput = { ...SOME_ACTIVITY, feed: null }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe('Listening since 11:30 UTC.')
    })
  })

  describe('with a connected feed but no listening start', () => {
    it('leaves out the listening line', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        listeningSince: null
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')).toStrictEqual([
        HEADING,
        '20m: EU 5 stations (strongest DL1ABC -7 dB)',
        'Nothing heard on 40m.'
      ])
    })
  })

  describe('with a listening time around the window length', () => {
    it.each([
      {
        since: '2026-12-04T12:00:00.000Z',
        expected:
          'Listening for 0 minutes so far, so the window is still filling.'
      },
      {
        since: '2026-12-04T11:59:30.000Z',
        expected:
          'Listening for 0 minutes so far, so the window is still filling.'
      },
      {
        since: '2026-12-04T11:59:00.000Z',
        expected:
          'Listening for 1 minute so far, so the window is still filling.'
      },
      {
        since: '2026-12-04T11:58:00.000Z',
        expected:
          'Listening for 2 minutes so far, so the window is still filling.'
      },
      {
        since: '2026-12-04T11:45:00.001Z',
        expected:
          'Listening for 14 minutes so far, so the window is still filling.'
      },
      {
        since: '2026-12-04T11:45:00.000Z',
        expected: 'Listening since 11:45 UTC.'
      },
      {
        since: '2026-12-04T11:44:59.999Z',
        expected: 'Listening since 11:44 UTC.'
      },
      {
        since: '2026-12-03T23:05:00.000Z',
        expected: 'Listening since 23:05 UTC.'
      }
    ])('describes listening since $since', ({ since, expected }) => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        listeningSince: since
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe(expected)
    })
  })

  /* suspected bug: a start after the update gives a negative duration */
  describe('with a listening start after the update', () => {
    it('describes a negative listening time', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        listeningSince: '2026-12-04T12:01:00.000Z'
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe(
        'Listening for -1 minutes so far, so the window is still filling.'
      )
    })
  })

  /* suspected bug: an unparseable start reads as NaN minutes */
  describe('with a listening start that is not a date', () => {
    it('describes the listening time as NaN', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        listeningSince: 'soon'
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe(
        'Listening for NaN minutes so far, so the window is still filling.'
      )
    })
  })

  /* suspected bug: the time is sliced from an assumed ISO string */
  describe('with a listening start in another format', () => {
    it('shows characters 11 to 16 of it as the time', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        listeningSince: 'Fri, 04 Dec 2026 11:30:00 GMT'
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[1]).toBe('Listening since  2026 UTC.')
    })
  })

  describe('with no bands', () => {
    it('ends after the listening line', () => {
      const activity: BandActivityOutput = { ...SOME_ACTIVITY, bands: [] }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')).toStrictEqual([
        HEADING,
        'Listening since 11:30 UTC.'
      ])
    })
  })

  describe('with three bands and nothing heard', () => {
    it('lists them all as quiet', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['80m', '40m', '20m'],
        cells: []
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n').slice(2)).toStrictEqual([
        'Nothing heard on 80m, 40m, 20m.'
      ])
    })
  })

  describe('with three cells on one band', () => {
    it('lists them by station count, most first', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['20m'],
        cells: [A_THIRD_CELL, A_CELL, ANOTHER_CELL]
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n').slice(2)).toStrictEqual([
        '20m: NA 9 stations (strongest K1ABC +4 dB); EU 5 stations (strongest DL1ABC -7 dB); AS 1 station (strongest JA1XYZ 0 dB)'
      ])
    })
  })

  describe('with two cells of equal station count', () => {
    it('keeps them in the order given', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['20m'],
        cells: [A_CELL, { ...ANOTHER_CELL, stations: A_CELL.stations }]
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n').slice(2)).toStrictEqual([
        '20m: EU 5 stations (strongest DL1ABC -7 dB); NA 5 stations (strongest K1ABC +4 dB)'
      ])
    })
  })

  describe('with cells on several bands', () => {
    it('lists the bands in the order given', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['20m', '80m', '40m'],
        cells: [A_40M_CELL, A_CELL]
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n').slice(2)).toStrictEqual([
        '20m: EU 5 stations (strongest DL1ABC -7 dB)',
        '40m: SA 2 stations (strongest PY2XYZ -15 dB)',
        'Nothing heard on 80m.'
      ])
    })
  })

  describe('with a cell on a band not in the list', () => {
    it('leaves it out', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['40m'],
        cells: [A_CELL]
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n').slice(2)).toStrictEqual([
        'Nothing heard on 40m.'
      ])
    })
  })

  describe('with a strongest signal', () => {
    it.each([
      { snr: 12, line: '20m: EU 5 stations (strongest DL1ABC +12 dB)' },
      { snr: 1, line: '20m: EU 5 stations (strongest DL1ABC +1 dB)' },
      { snr: 0, line: '20m: EU 5 stations (strongest DL1ABC 0 dB)' },
      { snr: -1, line: '20m: EU 5 stations (strongest DL1ABC -1 dB)' },
      { snr: -24, line: '20m: EU 5 stations (strongest DL1ABC -24 dB)' },
      { snr: 0.5, line: '20m: EU 5 stations (strongest DL1ABC +0.5 dB)' }
    ])('shows an SNR of $snr with its sign', ({ snr, line }) => {
      const cell = { ...A_CELL, strongest: { ...A_CELL.strongest, snr } }
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['20m'],
        cells: [cell]
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[2]).toBe(line)
    })
  })

  describe('with a station count', () => {
    it.each([
      { stations: 0, line: '20m: EU 0 stations (strongest DL1ABC -7 dB)' },
      { stations: 1, line: '20m: EU 1 station (strongest DL1ABC -7 dB)' },
      { stations: 2, line: '20m: EU 2 stations (strongest DL1ABC -7 dB)' },
      { stations: 3, line: '20m: EU 3 stations (strongest DL1ABC -7 dB)' }
    ])('counts $stations, singular only for 1', ({ stations, line }) => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        bands: ['20m'],
        cells: [{ ...A_CELL, stations }]
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[2]).toBe(line)
    })
  })

  describe('with zero receivers and an empty grid', () => {
    it('shows them in the heading', () => {
      const activity: BandActivityOutput = {
        ...SOME_ACTIVITY,
        receivers: 0,
        area: { grid: '', radiusMiles: 0 },
        windowMinutes: 0
      }

      const summary = summarizeBandActivity(activity)

      expect(summary.split('\n')[0]).toBe(
        "Signals heard by 0 PSKReporter receivers within 0 miles of grid , over the last 0 minutes, by band and the sender's continent."
      )
    })
  })
})
