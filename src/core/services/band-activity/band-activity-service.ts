import type { Coordinates } from '@domain/coordinates'
import type { GridSquare } from '@domain/grid-square'
import type { Station } from '@domain/station'

import { ActivityWindow } from './activity-window'
import { squaresWithin } from './grid-squares'
import { distanceKm, gridCenter, locatorCenter } from './maidenhead'
import { BANDS, CONTINENTS } from './model'
import type { BandActivity, FeedState, ReceiverArea, Reception } from './model'

/* what BandActivityService needs to learn where the station is */
export interface StationLookup {
  get(): Promise<Station>
}

/* what BandActivityService needs from a feed of reception reports */
export interface ReceptionFeed {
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
const RADIUS_MILES = 250
const KM_PER_MILE = 1.609344
const RADIUS_KM = RADIUS_MILES * KM_PER_MILE

/* with no one asking for a while, stop listening; a view polls far more
   often than this, so an open view keeps the feed alive */
const IDLE_TIMEOUT_MS = 10 * 60 * 1000
const IDLE_CHECK_MS = 60 * 1000

/* listens to PSKReporter only while someone wants band activity: the
   first snapshot opens the feed, and going unasked-for closes it */
/* what band activity offers the inbound side: a driving port */
export interface BandActivityMonitoring {
  snapshot(): Promise<BandActivity>
}

export class BandActivityService implements BandActivityMonitoring {
  #station: StationLookup
  #feed: ReceptionFeed
  #now: () => number
  #window = new ActivityWindow(WINDOW_MS)
  #area: ReceiverArea | null = null
  #center: Coordinates | null = null
  #listeningSince: number | null = null
  #lastAsked = 0

  constructor(station: StationLookup, feed: ReceptionFeed, now: () => number) {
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
      bands: BANDS,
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
    this.#feed.connect(squaresWithin(center, RADIUS_KM), reception =>
      this.#hear(reception)
    )

    this.#area = { grid: name, radiusMiles: RADIUS_MILES }
    this.#center = center
    this.#listeningSince = now
  }

  /* the broker sends whole squares, so the circle's edge is cut here */
  #hear(reception: Reception) {
    const receiver = locatorCenter(reception.receiverGrid)
    if (receiver === null || this.#center === null) return

    if (distanceKm(this.#center, receiver) <= RADIUS_KM)
      this.#window.add(reception)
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
