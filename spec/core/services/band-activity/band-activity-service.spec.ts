import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Callsign } from '@domain/callsign'
import { DXCC_EntityCode } from '@domain/dxcc-entity-code'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import { BandActivityService } from '@services/band-activity/band-activity-service'

import type {
  ReceptionFeedPort,
  StationLookup
} from '@services/band-activity/band-activity-service'
import type {
  BandActivity,
  FeedState,
  ReceiverArea,
  Reception
} from '@domain/band-activity'

type ReceptionListener = (reception: Reception) => void

type Connection = { squares: string[]; listener: ReceptionListener }

const SYSTEM_START = 0
const START = Date.UTC(2026, 11, 5, 12, 0)
const ONE_MILLISECOND = 1
const TEN_SECONDS = 10_000
const ONE_MINUTE = 60_000
const TEN_MINUTES = 10 * ONE_MINUTE
const FIFTEEN_MINUTES = 15 * ONE_MINUTE
const THIRTY_MINUTES = 30 * ONE_MINUTE

const A_GRID = 'FN31'
const A_SIX_CHARACTER_GRID = 'FN31pr'
const ANOTHER_GRID = 'EN52'

const THE_SOURCE = 'PSKReporter (pskreporter.info), via its MQTT feed'

const THE_BANDS = [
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
]

const THE_CONTINENTS = ['NA', 'SA', 'EU', 'AF', 'AS', 'OC']

const NO_ACTIVITY = {
  source: THE_SOURCE,
  updated: '2026-12-05T12:00:00.000Z',
  windowMinutes: 15,
  area: null,
  feed: null,
  listeningSince: null,
  receivers: 0,
  bands: THE_BANDS,
  continents: THE_CONTINENTS,
  cells: []
}

const THE_AREA_AROUND_FN31 = {
  grid: 'FN31',
  latitude: 41.5,
  longitude: -73,
  radiusMiles: 250
}

/* a subsquare's center is a fraction of a degree, so near enough will do */
const THE_AREA_AROUND_FN31PR = {
  grid: 'FN31pr',
  latitude: expect.closeTo(41.729167, 6),
  longitude: expect.closeTo(-72.708333, 6),
  radiusMiles: 250
}

const THE_AREA_AROUND_EN52 = {
  grid: 'EN52',
  latitude: 42.5,
  longitude: -89,
  radiusMiles: 250
}

const THE_SQUARES_NEAR_FN31 = [
  'FM18',
  'FM19',
  'FN10',
  'FN11',
  'FN12',
  'FN13',
  'FN14',
  'FM27',
  'FM28',
  'FM29',
  'FN20',
  'FN21',
  'FN22',
  'FN23',
  'FN24',
  'FN25',
  'FM37',
  'FM38',
  'FM39',
  'FN30',
  'FN31',
  'FN32',
  'FN33',
  'FN34',
  'FN35',
  'FM47',
  'FM48',
  'FM49',
  'FN40',
  'FN41',
  'FN42',
  'FN43',
  'FN44',
  'FN45',
  'FM58',
  'FM59',
  'FN50',
  'FN51',
  'FN52',
  'FN53',
  'FN54'
]

const THE_SQUARES_NEAR_FN31PR = [
  'FM19',
  'FN10',
  'FN11',
  'FN12',
  'FN13',
  'FN14',
  'FM28',
  'FM29',
  'FN20',
  'FN21',
  'FN22',
  'FN23',
  'FN24',
  'FN25',
  'FM38',
  'FM39',
  'FN30',
  'FN31',
  'FN32',
  'FN33',
  'FN34',
  'FN35',
  'FM48',
  'FM49',
  'FN40',
  'FN41',
  'FN42',
  'FN43',
  'FN44',
  'FN45',
  'FM58',
  'FM59',
  'FN50',
  'FN51',
  'FN52',
  'FN53',
  'FN54',
  'FN60',
  'FN61',
  'FN62'
]

const GERMANY = DXCC_EntityCode.parse(230)
const AUSTRALIA = DXCC_EntityCode.parse(150)
const NO_SUCH_ENTITY = DXCC_EntityCode.parse(999)

const A_RECEPTION: Reception = {
  band: '20m',
  mode: 'FT8',
  snr: -12,
  heardAt: START,
  sender: Callsign.parse('DL1ABC'),
  senderGrid: GridSquare.parse('JO62'),
  senderEntity: GERMANY,
  receiver: Callsign.parse('W1AW'),
  receiverGrid: GridSquare.parse('FN31pr')
}

const A_NEARBY_RECEPTION: Reception = {
  ...A_RECEPTION,
  receiverGrid: GridSquare.parse('FN42')
}

const ANOTHER_NEARBY_RECEPTION: Reception = {
  ...A_RECEPTION,
  receiver: Callsign.parse('K1TTT'),
  receiverGrid: GridSquare.parse('FN32fl')
}

const A_THIRD_NEARBY_RECEPTION: Reception = {
  ...A_RECEPTION,
  receiver: Callsign.parse('N1MM'),
  receiverGrid: GridSquare.parse('FN20')
}

/* FN34 and FN35 lie due north of FN31, three and four squares up: about
   207 and 276 miles away, so they bracket the radius in either unit */
const A_RECEPTION_207_MILES_AWAY: Reception = {
  ...A_RECEPTION,
  receiver: Callsign.parse('W1NNY'),
  receiverGrid: GridSquare.parse('FN34')
}

const A_RECEPTION_276_MILES_AWAY: Reception = {
  ...A_RECEPTION,
  receiver: Callsign.parse('VE2QC'),
  receiverGrid: GridSquare.parse('FN35')
}

const A_DISTANT_RECEPTION: Reception = {
  ...A_RECEPTION,
  receiver: Callsign.parse('W9XYZ'),
  receiverGrid: GridSquare.parse('EN52')
}

const A_RECEPTION_AT_AN_8_CHARACTER_GRID: Reception = {
  ...A_RECEPTION,
  receiverGrid: GridSquare.parse('FN31pr45')
}

const A_RECEPTION_AT_A_10_CHARACTER_GRID: Reception = {
  ...A_RECEPTION,
  receiverGrid: GridSquare.parse('FN31pr45ab')
}

const A_RECEPTION_FROM_AUSTRALIA: Reception = {
  ...A_NEARBY_RECEPTION,
  sender: Callsign.parse('VK2XYZ'),
  senderGrid: GridSquare.parse('QF56'),
  senderEntity: AUSTRALIA
}

const A_RECEPTION_FROM_AN_UNKNOWN_ENTITY: Reception = {
  ...A_NEARBY_RECEPTION,
  senderEntity: NO_SUCH_ENTITY
}

const A_RECEPTION_WITH_NO_SENDER_GRID: Reception = {
  ...A_NEARBY_RECEPTION,
  senderGrid: null
}

/* runs with the fake timers, so the idle checks see it move, but reads
   START when they start rather than the system time, and can jump ahead of
   them, so any read of Date.now in its place shows */
class FakeClock {
  #jumped = 0

  now = (): number => START + Date.now() - SYSTEM_START + this.#jumped

  jump(ms: number) {
    this.#jumped += ms
  }
}

/* behaves as PSKReporterFeed does: open from connect until close, with a
   state only while open */
class FakeFeed implements ReceptionFeedPort {
  connections: Connection[] = []
  closes = 0
  reportedState: FeedState = 'connecting'
  #open = false

  get open(): boolean {
    return this.#open
  }

  get state(): FeedState | null {
    return this.#open ? this.reportedState : null
  }

  connect(squares: string[], listener: ReceptionListener) {
    this.connections.push({ squares, listener })
    this.reportedState = 'connecting'
    this.#open = true
  }

  close() {
    this.closes++
    this.#open = false
  }

  hear(reception: Reception) {
    this.connections.at(-1)?.listener(reception)
  }
}

/* holds the station StationService would load, and can move the clock
   while loading it, as a slow read would */
class FakeStation implements StationLookup {
  grid: string | null
  delayMs = 0
  #clock: FakeClock

  constructor(grid: string | null, clock: FakeClock) {
    this.grid = grid
    this.#clock = clock
  }

  async get(): Promise<Station> {
    this.#clock.jump(this.delayMs)
    return stationAt(this.grid)
  }
}

function stationAt(grid: string | null): Station {
  return Station.of({
    callsign: Callsign.parse('W1AW'),
    operatorName: null,
    qth: null,
    grid: grid === null ? null : GridSquare.parse(grid)
  })
}

/* toEqual sees nothing inside a value object, so compare the area by the
   values it holds */
function partsOf({ grid, center, radius }: ReceiverArea) {
  return {
    grid: grid.toString(),
    latitude: center.latitude,
    longitude: center.longitude,
    radiusMiles: radius.miles
  }
}

function withPlainArea(activity: BandActivity) {
  return { ...activity, area: partsOf(activity.area!) }
}

function serviceAt(grid: string | null) {
  const clock = new FakeClock()
  const feed = new FakeFeed()
  const station = new FakeStation(grid, clock)
  const service = new BandActivityService(station, feed, clock.now)
  return { clock, feed, station, service }
}

describe('BandActivityService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(SYSTEM_START)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('snapshot', () => {
    describe('without a grid', () => {
      it('resolves to activity with no area, feed or listening time', async () => {
        const { service } = serviceAt(null)

        const activity = await service.snapshot()

        expect(activity).toEqual(NO_ACTIVITY)
      })

      it('does not connect to the feed', async () => {
        const { feed, service } = serviceAt(null)

        await service.snapshot()

        expect(feed.connections.length).toBe(0)
      })

      /* oddity: every snapshot without a grid closes the feed, open or not */
      it('closes the feed though it was never opened', async () => {
        const { feed, service } = serviceAt(null)

        await service.snapshot()

        expect(feed.closes).toBe(1)
      })
    })

    describe('with a grid', () => {
      it('connects to the feed once', async () => {
        const { feed, service } = serviceAt(A_GRID)

        await service.snapshot()

        expect(feed.connections.length).toBe(1)
      })

      it('connects for the squares within 250 miles of the grid', async () => {
        const { feed, service } = serviceAt(A_GRID)

        await service.snapshot()

        expect(feed.connections[0].squares).toEqual(THE_SQUARES_NEAR_FN31)
      })

      it('resolves to activity with the area, feed state and listening time', async () => {
        const { service } = serviceAt(A_GRID)

        const activity = await service.snapshot()

        expect(withPlainArea(activity)).toEqual({
          ...NO_ACTIVITY,
          area: THE_AREA_AROUND_FN31,
          feed: 'connecting',
          listeningSince: '2026-12-05T12:00:00.000Z'
        })
      })

      it('reports the state the feed is in', async () => {
        const { feed, service } = serviceAt(A_GRID)
        await service.snapshot()
        feed.reportedState = 'connected'

        const activity = await service.snapshot()

        expect(activity.feed).toBe('connected')
      })

      it('starts listening when asked, however long the station takes to load', async () => {
        const { station, service } = serviceAt(A_GRID)
        station.delayMs = ONE_MINUTE

        const activity = await service.snapshot()

        expect([activity.updated, activity.listeningSince]).toEqual([
          '2026-12-05T12:00:00.000Z',
          '2026-12-05T12:00:00.000Z'
        ])
      })
    })

    describe('with a six character grid', () => {
      it('names the area by the whole grid and centers it on the subsquare', async () => {
        const { service } = serviceAt(A_SIX_CHARACTER_GRID)

        const activity = await service.snapshot()

        expect(partsOf(activity.area!)).toEqual(THE_AREA_AROUND_FN31PR)
      })

      it('connects for the squares within 250 miles of the subsquare', async () => {
        const { feed, service } = serviceAt(A_SIX_CHARACTER_GRID)

        await service.snapshot()

        expect(feed.connections[0].squares).toEqual(THE_SQUARES_NEAR_FN31PR)
      })
    })

    describe('when asked again with the same grid', () => {
      it('does not reconnect', async () => {
        const { feed, service } = serviceAt(A_GRID)
        await service.snapshot()

        await service.snapshot()

        expect(feed.connections.length).toBe(1)
      })

      it('keeps the time it started listening', async () => {
        const { service } = serviceAt(A_GRID)
        await service.snapshot()
        vi.advanceTimersByTime(ONE_MINUTE)

        const activity = await service.snapshot()

        expect([activity.updated, activity.listeningSince]).toEqual([
          '2026-12-05T12:01:00.000Z',
          '2026-12-05T12:00:00.000Z'
        ])
      })

      it('keeps the receptions it heard', async () => {
        const { feed, service } = serviceAt(A_GRID)
        await service.snapshot()
        feed.hear(A_NEARBY_RECEPTION)

        const activity = await service.snapshot()

        expect(activity.receivers).toBe(1)
      })
    })

    describe('when asked again with a different grid', () => {
      it('reconnects for the squares around the new grid', async () => {
        const { feed, station, service } = serviceAt(A_GRID)
        await service.snapshot()
        station.grid = ANOTHER_GRID

        await service.snapshot()

        expect(feed.connections.map(({ squares }) => squares[0])).toEqual([
          'FM18',
          'EM39'
        ])
      })

      it('does not close the feed itself', async () => {
        const { feed, station, service } = serviceAt(A_GRID)
        await service.snapshot()
        station.grid = ANOTHER_GRID

        await service.snapshot()

        expect(feed.closes).toBe(0)
      })

      it('names the new area and restarts its listening time', async () => {
        const { station, service } = serviceAt(A_GRID)
        await service.snapshot()
        station.grid = ANOTHER_GRID
        vi.advanceTimersByTime(ONE_MINUTE)

        const activity = await service.snapshot()

        expect([partsOf(activity.area!), activity.listeningSince]).toEqual([
          THE_AREA_AROUND_EN52,
          '2026-12-05T12:01:00.000Z'
        ])
      })

      it('forgets the receptions heard near the old grid', async () => {
        const { feed, station, service } = serviceAt(A_GRID)
        await service.snapshot()
        feed.hear(A_NEARBY_RECEPTION)
        station.grid = ANOTHER_GRID

        const activity = await service.snapshot()

        expect(activity.receivers).toBe(0)
      })
    })

    describe('when asked again without a grid', () => {
      it('closes the feed', async () => {
        const { feed, station, service } = serviceAt(A_GRID)
        await service.snapshot()
        station.grid = null

        await service.snapshot()

        expect(feed.closes).toBe(1)
      })

      it('resolves to activity with no area, feed, listening time or receptions', async () => {
        const { feed, station, service } = serviceAt(A_GRID)
        await service.snapshot()
        feed.hear(A_NEARBY_RECEPTION)
        station.grid = null

        const activity = await service.snapshot()

        expect(activity).toEqual(NO_ACTIVITY)
      })
    })

    describe('after the feed closed for being idle', () => {
      it('reconnects with the same grid', async () => {
        const { feed, service } = serviceAt(A_GRID)
        await service.snapshot()
        vi.advanceTimersByTime(THIRTY_MINUTES)

        await service.snapshot()

        expect(feed.connections.length).toBe(2)
      })

      it('restarts its listening time', async () => {
        const { service } = serviceAt(A_GRID)
        await service.snapshot()
        vi.advanceTimersByTime(THIRTY_MINUTES)

        const activity = await service.snapshot()

        expect(activity.listeningSince).toBe('2026-12-05T12:30:00.000Z')
      })
    })
  })

  describe('hearing receptions', () => {
    it('tallies a receiver within 250 miles', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_NEARBY_RECEPTION)

      const activity = await service.snapshot()

      expect([activity.receivers, activity.cells]).toEqual([
        1,
        [
          {
            band: '20m',
            continent: 'EU',
            reports: 1,
            stations: 1,
            strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -12 },
            lastHeard: '2026-12-05T12:00:00.000Z'
          }
        ]
      ])
    })

    it('counts three receivers within 250 miles', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_NEARBY_RECEPTION)
      feed.hear(ANOTHER_NEARBY_RECEPTION)
      feed.hear(A_THIRD_NEARBY_RECEPTION)

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(3)
    })

    it('ignores a receiver beyond 250 miles', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_DISTANT_RECEPTION)

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(0)
    })

    it('tallies a receiver beyond 250 kilometers but within 250 miles', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_RECEPTION_207_MILES_AWAY)

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(1)
    })

    it('ignores a receiver beyond 250 miles in a square it listens to', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_RECEPTION_276_MILES_AWAY)

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(0)
    })

    it.each([
      ['an 8-character', A_RECEPTION_AT_AN_8_CHARACTER_GRID],
      ['a 10-character', A_RECEPTION_AT_A_10_CHARACTER_GRID]
    ])(
      'tallies a receiver within 250 miles at %s grid',
      async (_length, reception) => {
        const { feed, service } = serviceAt(A_GRID)
        await service.snapshot()
        feed.hear(reception)

        const activity = await service.snapshot()

        expect(activity.receivers).toBe(1)
      }
    )

    it("tallies a sender under its entity's continent", async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_RECEPTION_FROM_AUSTRALIA)

      const activity = await service.snapshot()

      expect(activity.cells).toEqual([
        {
          band: '20m',
          continent: 'OC',
          reports: 1,
          stations: 1,
          strongest: { callsign: 'VK2XYZ', grid: 'QF56', snr: -12 },
          lastHeard: '2026-12-05T12:00:00.000Z'
        }
      ])
    })

    it('ignores a sender whose entity has no continent', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_RECEPTION_FROM_AN_UNKNOWN_ENTITY)

      const activity = await service.snapshot()

      expect([activity.receivers, activity.cells]).toEqual([0, []])
    })

    it('tallies a sender with no grid, giving its grid as empty', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_RECEPTION_WITH_NO_SENDER_GRID)

      const activity = await service.snapshot()

      expect(activity.cells[0].strongest).toEqual({
        callsign: 'DL1ABC',
        grid: '',
        snr: -12
      })
    })

    it('counts a reception heard fifteen minutes before the snapshot', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear({ ...A_NEARBY_RECEPTION, heardAt: START - FIFTEEN_MINUTES })

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(1)
    })

    it('drops a reception heard more than fifteen minutes before the snapshot', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear({
        ...A_NEARBY_RECEPTION,
        heardAt: START - FIFTEEN_MINUTES - ONE_MILLISECOND
      })

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(0)
    })

    it('drops a reception once its clock is more than fifteen minutes past it', async () => {
      const { clock, feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      feed.hear(A_NEARBY_RECEPTION)
      clock.jump(FIFTEEN_MINUTES + ONE_MILLISECOND)

      const activity = await service.snapshot()

      expect(activity.receivers).toBe(0)
    })

    it('ignores receptions from a feed it has stopped listening to', async () => {
      const { feed, station, service } = serviceAt(A_GRID)
      await service.snapshot()
      station.grid = null
      await service.snapshot()

      const hearing = () => feed.hear(A_NEARBY_RECEPTION)

      expect(hearing).not.toThrow()
    })
  })

  describe('going idle', () => {
    it('does not close a feed it never opened', () => {
      const { feed } = serviceAt(A_GRID)

      vi.advanceTimersByTime(THIRTY_MINUTES)

      expect(feed.closes).toBe(0)
    })

    it('does not close the feed exactly ten minutes after the last snapshot', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()

      vi.advanceTimersByTime(TEN_MINUTES)

      expect(feed.closes).toBe(0)
    })

    it('does not close the feed a millisecond short of ten minutes', async () => {
      const { feed, service } = serviceAt(A_GRID)
      vi.advanceTimersByTime(ONE_MILLISECOND)
      await service.snapshot()

      vi.advanceTimersByTime(TEN_MINUTES - ONE_MILLISECOND)

      expect(feed.closes).toBe(0)
    })

    it('closes the feed at a check a millisecond past ten minutes', async () => {
      const { feed, service } = serviceAt(A_GRID)
      vi.advanceTimersByTime(ONE_MINUTE - ONE_MILLISECOND)
      await service.snapshot()

      vi.advanceTimersByTime(TEN_MINUTES + ONE_MILLISECOND)

      expect(feed.closes).toBe(1)
    })

    it('waits for the next minute check to close the feed', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()

      vi.advanceTimersByTime(TEN_MINUTES + ONE_MINUTE - ONE_MILLISECOND)

      expect(feed.closes).toBe(0)
    })

    it('closes the feed at the first minute check past ten minutes', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()

      vi.advanceTimersByTime(TEN_MINUTES + ONE_MINUTE)

      expect(feed.closes).toBe(1)
    })

    it('closes the feed at the next check once its clock is past ten minutes', async () => {
      const { clock, feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      clock.jump(TEN_MINUTES)

      vi.advanceTimersByTime(ONE_MINUTE)

      expect(feed.closes).toBe(1)
    })

    it('does not close the feed while its clock is at ten minutes', async () => {
      const { clock, feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      clock.jump(TEN_MINUTES - ONE_MINUTE)

      vi.advanceTimersByTime(ONE_MINUTE)

      expect(feed.closes).toBe(0)
    })

    it('closes the feed only once', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()

      vi.advanceTimersByTime(THIRTY_MINUTES)

      expect(feed.closes).toBe(1)
    })

    it('keeps the feed open while a view polls every ten seconds', async () => {
      const { feed, service } = serviceAt(A_GRID)
      await service.snapshot()
      setInterval(() => service.snapshot(), TEN_SECONDS)

      await vi.advanceTimersByTimeAsync(THIRTY_MINUTES)

      expect([feed.connections.length, feed.closes]).toEqual([1, 0])
    })
  })
})
