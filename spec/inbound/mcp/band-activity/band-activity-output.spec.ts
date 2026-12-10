import { describe, expect, it } from 'vitest'

import { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'
import { GridSquare } from '@domain/grid-square'
import { toBandActivityOutput } from '@inbound/mcp/band-activity/band-activity-output'

import type {
  ActivityCell,
  BandActivity,
  ReceiverArea
} from '@domain/band-activity'

const THE_SOURCE = 'PSKReporter (pskreporter.info), via its MQTT feed'

const A_20M_EUROPE_CELL: ActivityCell = {
  band: '20m',
  continent: 'EU',
  reports: 12,
  stations: 5,
  strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -7 },
  lastHeard: '2026-12-05T18:41:00.000Z'
}

const A_20M_NORTH_AMERICA_CELL: ActivityCell = {
  band: '20m',
  continent: 'NA',
  reports: 30,
  stations: 9,
  strongest: { callsign: 'K1ABC', grid: 'FN42', snr: 4 },
  lastHeard: '2026-12-05T18:42:30.000Z'
}

const A_40M_SOUTH_AMERICA_CELL: ActivityCell = {
  band: '40m',
  continent: 'SA',
  reports: 1,
  stations: 1,
  strongest: { callsign: 'PY2XYZ', grid: 'GG66', snr: 0 },
  lastHeard: '2026-12-05T18:39:00.000Z'
}

/* the center of FN31pr, near enough; it never reaches the wire */
const THE_CENTER_OF_FN31PR = Coordinates.of(41.729167, -72.708333)

const AN_AREA_AROUND_FN31PR: ReceiverArea = {
  grid: GridSquare.parse('FN31pr'),
  center: THE_CENTER_OF_FN31PR,
  radius: Distance.miles(250)
}

/* what BandActivityService returns when the station has no grid */
const SOME_ACTIVITY_WITHOUT_A_GRID: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: null,
  feed: null,
  listeningSince: null,
  receivers: 0,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: []
}

/* what BandActivityService returns on the first snapshot */
const SOME_ACTIVITY_JUST_CONNECTING: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: AN_AREA_AROUND_FN31PR,
  feed: 'connecting',
  listeningSince: '2026-12-05T18:42:37.512Z',
  receivers: 0,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: []
}

/* what BandActivityService returns after a cell is heard */
const SOME_ACTIVITY_WITH_ONE_CELL: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: AN_AREA_AROUND_FN31PR,
  feed: 'connected',
  listeningSince: '2026-12-05T18:30:00.000Z',
  receivers: 2,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: [A_20M_EUROPE_CELL]
}

/* what BandActivityService returns after listening a full window */
const SOME_ACTIVITY_HEARD: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: AN_AREA_AROUND_FN31PR,
  feed: 'reconnecting',
  listeningSince: '2026-12-05T18:20:04.118Z',
  receivers: 7,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: [A_20M_EUROPE_CELL, A_20M_NORTH_AMERICA_CELL, A_40M_SOUTH_AMERICA_CELL]
}

const THE_ACTIVITY_WITHOUT_A_GRID_OUTPUT = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: null,
  feed: null,
  listeningSince: null,
  receivers: 0,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: []
}

const THE_ACTIVITY_JUST_CONNECTING_OUTPUT = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: { grid: 'FN31pr', radiusMiles: 250 },
  feed: 'connecting',
  listeningSince: '2026-12-05T18:42:37.512Z',
  receivers: 0,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: []
}

const THE_ACTIVITY_WITH_ONE_CELL_OUTPUT = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: { grid: 'FN31pr', radiusMiles: 250 },
  feed: 'connected',
  listeningSince: '2026-12-05T18:30:00.000Z',
  receivers: 2,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: [
    {
      band: '20m',
      continent: 'EU',
      reports: 12,
      stations: 5,
      strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -7 },
      lastHeard: '2026-12-05T18:41:00.000Z'
    }
  ]
}

const THE_ACTIVITY_HEARD_OUTPUT = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: { grid: 'FN31pr', radiusMiles: 250 },
  feed: 'reconnecting',
  listeningSince: '2026-12-05T18:20:04.118Z',
  receivers: 7,
  bands: ['40m', '20m'],
  continents: ['NA', 'SA', 'EU'],
  cells: [
    {
      band: '20m',
      continent: 'EU',
      reports: 12,
      stations: 5,
      strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -7 },
      lastHeard: '2026-12-05T18:41:00.000Z'
    },
    {
      band: '20m',
      continent: 'NA',
      reports: 30,
      stations: 9,
      strongest: { callsign: 'K1ABC', grid: 'FN42', snr: 4 },
      lastHeard: '2026-12-05T18:42:30.000Z'
    },
    {
      band: '40m',
      continent: 'SA',
      reports: 1,
      stations: 1,
      strongest: { callsign: 'PY2XYZ', grid: 'GG66', snr: 0 },
      lastHeard: '2026-12-05T18:39:00.000Z'
    }
  ]
}

function activityWithin(grid: string, radius: Distance): BandActivity {
  return {
    ...SOME_ACTIVITY_JUST_CONNECTING,
    area: {
      grid: GridSquare.parse(grid),
      center: THE_CENTER_OF_FN31PR,
      radius
    }
  }
}

describe('toBandActivityOutput', () => {
  describe('without an area', () => {
    it('returns the activity with no area', () => {
      const output = toBandActivityOutput(SOME_ACTIVITY_WITHOUT_A_GRID)

      expect(output).toEqual(THE_ACTIVITY_WITHOUT_A_GRID_OUTPUT)
    })
  })

  describe('with an area', () => {
    it.each([
      ['FN31', Distance.miles(250), { grid: 'FN31', radiusMiles: 250 }],
      ['fn31PR', Distance.miles(100), { grid: 'FN31pr', radiusMiles: 100 }],
      ['FN31pr45ab', Distance.miles(0), { grid: 'FN31pr45ab', radiusMiles: 0 }]
    ])(
      'gives the area around %s as its grid text and its radius in miles',
      (grid, radius, expected) => {
        const output = toBandActivityOutput(activityWithin(grid, radius))

        expect(output.area).toEqual(expected)
      }
    )

    it('gives a radius set in kilometers in miles', () => {
      const activity = activityWithin('FN31', Distance.km(1.609344))

      const output = toBandActivityOutput(activity)

      expect(output.area?.radiusMiles).toBe(1)
    })

    it('leaves the activity it maps as it was', () => {
      const activity = { ...SOME_ACTIVITY_JUST_CONNECTING }

      toBandActivityOutput(activity)

      expect(activity.area).toBe(AN_AREA_AROUND_FN31PR)
    })
  })

  describe('with no cells', () => {
    it('returns the activity with the area as plain data', () => {
      const output = toBandActivityOutput(SOME_ACTIVITY_JUST_CONNECTING)

      expect(output).toEqual(THE_ACTIVITY_JUST_CONNECTING_OUTPUT)
    })
  })

  describe('with one cell', () => {
    it('returns the activity with its cell', () => {
      const output = toBandActivityOutput(SOME_ACTIVITY_WITH_ONE_CELL)

      expect(output).toEqual(THE_ACTIVITY_WITH_ONE_CELL_OUTPUT)
    })
  })

  describe('with three cells', () => {
    it('returns the activity with all three cells, in order', () => {
      const output = toBandActivityOutput(SOME_ACTIVITY_HEARD)

      expect(output).toEqual(THE_ACTIVITY_HEARD_OUTPUT)
    })
  })
})
