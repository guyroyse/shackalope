import { ACTIVITY_BANDS } from '@domain/band-activity'
import type {
  BandActivity,
  FeedState,
  ReceiverArea,
  Reception
} from '@domain/band-activity'
import { CONTINENTS } from '@domain/continent'
import type { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'
import type { GridSquare } from '@domain/grid-square'
import type { Station } from '@domain/station'

import { ActivityWindow } from './activity-window'
import { continentOf } from './dxcc-continents'
import { squaresWithin } from './grid-squares'
import { distanceBetween, gridCenter } from './maidenhead'

export interface BandActivityMonitoringPort {
  snapshot(): Promise<BandActivity>
}

export interface StationLookup {
  get(): Promise<Station>
}

export interface ReceptionFeedPort {
  readonly open: boolean
  readonly state: FeedState | null
  connect(squares: string[], onReception: (reception: Reception) => void): void
  close(): void
}

const SOURCE = 'PSKReporter (pskreporter.info), via its MQTT feed'
const WINDOW_MINUTES = 15
const WINDOW_MS = WINDOW_MINUTES * 60 * 1000

/* near enough that receivers share our propagation, far enough for plenty
   of them; a fixed radius until views get settings of their own */
const RADIUS = Distance.miles(250)

/* with no one asking for a while, stop listening; a view polls far more
   often than this, so an open view keeps the feed alive */
const IDLE_TIMEOUT_MS = 10 * 60 * 1000
const IDLE_CHECK_MS = 60 * 1000

export class BandActivityService implements BandActivityMonitoringPort {
  #station: StationLookup
  #feed: ReceptionFeedPort
  #now: () => number
  #window = new ActivityWindow(WINDOW_MS)
  #area: ReceiverArea | null = null
  #center: Coordinates | null = null
  #listeningSince: number | null = null
  #lastAsked = 0

  constructor(
    station: StationLookup,
    feed: ReceptionFeedPort,
    now: () => number
  ) {
    this.#station = station
    this.#feed = feed
    this.#now = now

    setInterval(() => this.#closeIfIdle(), IDLE_CHECK_MS).unref()
  }

  async snapshot(): Promise<BandActivity> {
    const now = this.#now()
    this.#lastAsked = now

    const { grid } = await this.#station.get()

    if (grid === null) {
      this.#stop()
    } else {
      this.#listenNear(grid, now)
    }

    const { receivers, cells } = this.#window.tally(now)

    return {
      source: SOURCE,
      updated: new Date(now).toISOString(),
      windowMinutes: WINDOW_MINUTES,
      area: this.#area,
      feed: this.#feed.state,
      listeningSince: toISO(this.#listeningSince),
      receivers,
      bands: ACTIVITY_BANDS,
      continents: CONTINENTS,
      cells
    }
  }

  /* reconnects only when the station's grid changes; an area means the
     feed is open, since only stopping closes it */
  #listenNear(grid: GridSquare, now: number) {
    const name = grid.toString()
    if (this.#area?.grid === name) return

    const center = gridCenter(grid)

    this.#window.clear()
    this.#feed.connect(squaresWithin(center, RADIUS), reception =>
      this.#hear(reception)
    )

    this.#area = { grid: name, radiusMiles: RADIUS.miles }
    this.#center = center
    this.#listeningSince = now
  }

  /* the broker sends whole squares, so the circle's edge is cut here */
  #hear(reception: Reception) {
    const continent = continentOf(reception.senderEntity)
    if (continent === null || this.#center === null) return

    const receiver = gridCenter(reception.receiverGrid)
    if (distanceBetween(this.#center, receiver).isAtMost(RADIUS))
      this.#window.add(reception, continent)
  }

  #closeIfIdle() {
    if (this.#feed.open && this.#now() - this.#lastAsked > IDLE_TIMEOUT_MS)
      this.#stop()
  }

  #stop() {
    this.#feed.close()
    this.#window.clear()
    this.#area = null
    this.#center = null
    this.#listeningSince = null
  }
}

function toISO(time: number | null): string | null {
  return time === null ? null : new Date(time).toISOString()
}
