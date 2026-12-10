import type { Band } from './band'
import type { Callsign } from './callsign'
import type { Continent } from './continent'
import type { Coordinates } from './coordinates'
import type { DXCC_EntityCode } from './dxcc-entity-code'
import type { Distance } from './distance'
import type { GridSquare } from './grid-square'

export type FeedState = 'connecting' | 'connected' | 'reconnecting'

/* one reception report: a receiver near us heard a sender somewhere;
   senderEntity is the sender's DXCC entity code, and senderGrid is null
   when the source gave none we could read */
export type Reception = {
  band: Band
  mode: string
  snr: number
  heardAt: number
  sender: Callsign
  senderGrid: GridSquare | null
  senderEntity: DXCC_EntityCode
  receiver: Callsign
  receiverGrid: GridSquare
}

export type StrongestSignal = {
  callsign: string
  grid: string
  snr: number
}

export type ActivityCell = {
  band: Band
  continent: Continent
  reports: number
  stations: number
  strongest: StrongestSignal
  lastHeard: string
}

/* receivers within the radius of the center of the station's grid count
   as near us */
export type ReceiverArea = {
  grid: GridSquare
  center: Coordinates
  radius: Distance
}

export type BandActivity = {
  source: string
  updated: string
  windowMinutes: number
  /* null until the station has a grid, which says where "near us" is */
  area: ReceiverArea | null
  feed: FeedState | null
  listeningSince: string | null
  receivers: number
  bands: Band[]
  continents: Continent[]
  cells: ActivityCell[]
}

export const ACTIVITY_BANDS: Band[] = [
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
