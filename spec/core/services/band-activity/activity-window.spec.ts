import { describe, expect, it } from 'vitest'

import type { Band } from '@domain/band'
import { ActivityWindow } from '@services/band-activity/activity-window'

import type { WindowTally } from '@services/band-activity/activity-window'
import type { ActivityCell, Reception } from '@domain/band-activity'

const FIFTEEN_MINUTES = 15 * 60_000
const NOW = Date.parse('2026-12-04T12:00:00.000Z')
const THE_CUTOFF = NOW - FIFTEEN_MINUTES

const A_RECEPTION: Reception = {
  band: '20m',
  mode: 'FT8',
  snr: -12,
  heardAt: NOW - 60_000,
  sender: 'DL1ABC',
  senderGrid: 'JO62',
  senderContinent: 'EU',
  receiver: 'W1AW',
  receiverGrid: 'FN31'
}

const ANOTHER_RECEPTION: Reception = {
  ...A_RECEPTION,
  snr: -3,
  heardAt: NOW - 120_000,
  sender: 'G4XYZ',
  senderGrid: 'IO91',
  receiver: 'K1TTT'
}

const A_THIRD_RECEPTION: Reception = {
  ...A_RECEPTION,
  snr: -20,
  heardAt: NOW - 30_000,
  receiver: 'N1MM'
}

const A_40M_RECEPTION: Reception = {
  ...A_RECEPTION,
  band: '40m',
  heardAt: NOW - 90_000
}

const AN_ASIAN_RECEPTION: Reception = {
  ...A_RECEPTION,
  sender: 'JA1XYZ',
  senderGrid: 'PM95',
  senderContinent: 'AS',
  heardAt: NOW - 45_000
}

const AN_OLD_RECEPTION: Reception = {
  ...A_RECEPTION,
  heardAt: THE_CUTOFF - 1,
  sender: 'OLD1'
}

const AN_EDGE_RECEPTION: Reception = {
  ...A_RECEPTION,
  heardAt: THE_CUTOFF,
  sender: 'EDGE1'
}

const NO_TALLY: WindowTally = { receivers: 0, cells: [] }

const A_RECEPTION_CELL: ActivityCell = {
  band: '20m',
  continent: 'EU',
  reports: 1,
  stations: 1,
  strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -12 },
  lastHeard: '2026-12-04T11:59:00.000Z'
}

describe('ActivityWindow (characterization)', () => {
  describe('when empty', () => {
    it('tallies no receivers and no cells', () => {
      const window = windowWith()

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(NO_TALLY)
    })
  })

  describe('with one reception', () => {
    it('tallies one receiver and one cell', () => {
      const window = windowWith(A_RECEPTION)

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual({ receivers: 1, cells: [A_RECEPTION_CELL] })
    })
  })

  describe('with a reception on each known band', () => {
    it.each<Band>([
      '160m',
      '80m',
      '60m',
      '40m',
      '30m',
      '20m',
      '17m',
      '15m',
      '12m',
      '10m',
      '6m'
    ])('tallies a cell for %s', band => {
      const window = windowWith({ ...A_RECEPTION, band })

      const tally = window.tally(NOW)

      expect(tally.cells.map(cell => cell.band)).toStrictEqual([band])
    })
  })

  describe('with a reception on a band above 6m', () => {
    it.each<Band>(['2m', '70cm', '23cm'])('ignores %j', band => {
      const window = windowWith({ ...A_RECEPTION, band })

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(NO_TALLY)
    })
  })

  describe('with three receptions in one cell', () => {
    it('tallies them into one cell', () => {
      const window = windowWith(
        A_RECEPTION,
        ANOTHER_RECEPTION,
        A_THIRD_RECEPTION
      )

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual({
        receivers: 3,
        cells: [
          {
            band: '20m',
            continent: 'EU',
            reports: 3,
            stations: 2,
            strongest: { callsign: 'G4XYZ', grid: 'IO91', snr: -3 },
            lastHeard: '2026-12-04T11:59:30.000Z'
          }
        ]
      })
    })
  })

  describe('with two receptions of equal strength', () => {
    it('keeps the first as the strongest', () => {
      const window = windowWith(A_RECEPTION, {
        ...ANOTHER_RECEPTION,
        snr: A_RECEPTION.snr
      })

      const tally = window.tally(NOW)

      expect(tally.cells[0].strongest).toStrictEqual({
        callsign: 'DL1ABC',
        grid: 'JO62',
        snr: -12
      })
    })
  })

  describe('with a later reception heard earlier', () => {
    it('keeps the latest time as last heard', () => {
      const window = windowWith(A_THIRD_RECEPTION, A_RECEPTION)

      const tally = window.tally(NOW)

      expect(tally.cells[0].lastHeard).toBe('2026-12-04T11:59:30.000Z')
    })
  })

  describe('with receptions in three cells', () => {
    it('tallies a cell for each, in the order first heard', () => {
      const window = windowWith(
        A_RECEPTION,
        A_40M_RECEPTION,
        AN_ASIAN_RECEPTION,
        ANOTHER_RECEPTION
      )

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual({
        receivers: 2,
        cells: [
          {
            band: '20m',
            continent: 'EU',
            reports: 2,
            stations: 2,
            strongest: { callsign: 'G4XYZ', grid: 'IO91', snr: -3 },
            lastHeard: '2026-12-04T11:59:00.000Z'
          },
          {
            band: '40m',
            continent: 'EU',
            reports: 1,
            stations: 1,
            strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -12 },
            lastHeard: '2026-12-04T11:58:30.000Z'
          },
          {
            band: '20m',
            continent: 'AS',
            reports: 1,
            stations: 1,
            strongest: { callsign: 'JA1XYZ', grid: 'PM95', snr: -12 },
            lastHeard: '2026-12-04T11:59:15.000Z'
          }
        ]
      })
    })
  })

  describe('with a reception at the window edge', () => {
    it('counts it', () => {
      const window = windowWith(AN_EDGE_RECEPTION)

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual({
        receivers: 1,
        cells: [
          {
            band: '20m',
            continent: 'EU',
            reports: 1,
            stations: 1,
            strongest: { callsign: 'EDGE1', grid: 'JO62', snr: -12 },
            lastHeard: '2026-12-04T11:45:00.000Z'
          }
        ]
      })
    })
  })

  describe('with a reception just older than the window', () => {
    it('drops it', () => {
      const window = windowWith(AN_OLD_RECEPTION)

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(NO_TALLY)
    })
  })

  describe('with an old reception behind one still in the window', () => {
    it('leaves it out of the tally', () => {
      const window = windowWith(A_RECEPTION, AN_OLD_RECEPTION)

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual({ receivers: 1, cells: [A_RECEPTION_CELL] })
    })
  })

  describe('with a reception heard after now', () => {
    it('counts it', () => {
      const window = windowWith({ ...A_RECEPTION, heardAt: NOW + 60_000 })

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual({
        receivers: 1,
        cells: [
          {
            band: '20m',
            continent: 'EU',
            reports: 1,
            stations: 1,
            strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -12 },
            lastHeard: '2026-12-04T12:01:00.000Z'
          }
        ]
      })
    })
  })

  describe('after a tally has dropped every reception', () => {
    it('no longer counts them at an earlier time', () => {
      const window = windowWith(A_RECEPTION)
      window.tally(NOW + FIFTEEN_MINUTES)

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(NO_TALLY)
    })
  })

  describe('after a tally has dropped the oldest receptions', () => {
    it('counts only the rest at an earlier time', () => {
      const window = windowWith(
        AN_OLD_RECEPTION,
        AN_EDGE_RECEPTION,
        A_RECEPTION
      )
      window.tally(NOW + 1)

      const tally = window.tally(NOW - 1)

      expect(tally).toStrictEqual({ receivers: 1, cells: [A_RECEPTION_CELL] })
    })
  })

  describe('after a tally that dropped nothing', () => {
    it('counts the same receptions at an earlier time', () => {
      const window = windowWith(AN_EDGE_RECEPTION, A_RECEPTION)
      window.tally(NOW)

      const tally = window.tally(NOW - 1)

      expect(tally).toStrictEqual({
        receivers: 1,
        cells: [
          {
            band: '20m',
            continent: 'EU',
            reports: 2,
            stations: 2,
            strongest: { callsign: 'EDGE1', grid: 'JO62', snr: -12 },
            lastHeard: '2026-12-04T11:59:00.000Z'
          }
        ]
      })
    })
  })

  describe('when cleared', () => {
    it('tallies nothing', () => {
      const window = windowWith(A_RECEPTION, A_40M_RECEPTION)
      window.clear()

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(NO_TALLY)
    })
  })

  describe('with a duration of 0', () => {
    it.each([
      {
        moment: 'now',
        heardAt: NOW,
        expected: {
          receivers: 1,
          cells: [
            { ...A_RECEPTION_CELL, lastHeard: '2026-12-04T12:00:00.000Z' }
          ]
        }
      },
      { moment: 'a millisecond ago', heardAt: NOW - 1, expected: NO_TALLY }
    ])('tallies a reception heard $moment', ({ heardAt, expected }) => {
      const window = new ActivityWindow(0)
      window.add({ ...A_RECEPTION, heardAt })

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(expected)
    })
  })

  describe('with a reception heard at no time', () => {
    it('drops it when it comes first', () => {
      const window = windowWith({ ...A_RECEPTION, heardAt: NaN })

      const tally = window.tally(NOW)

      expect(tally).toStrictEqual(NO_TALLY)
    })

    /* suspected bug: NaN is never older than the cutoff, so it's tallied,
       and the cell's last-heard time becomes an invalid date */
    it('throws when it follows one in the window', () => {
      const window = windowWith(A_RECEPTION, { ...A_RECEPTION, heardAt: NaN })

      const tallying = () => window.tally(NOW)

      expect(tallying).toThrow(new RangeError('Invalid time value'))
    })
  })
})

function windowWith(...receptions: Reception[]): ActivityWindow {
  const window = new ActivityWindow(FIFTEEN_MINUTES)
  for (const reception of receptions) window.add(reception)
  return window
}
