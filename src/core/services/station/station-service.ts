import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'

/* what the station offers the inbound side: a driving port */
export interface StationManagement {
  get(): Promise<Station>
  update(changes: StationChanges): Promise<Station>
}

/* what StationService needs from storage: a driven port */
export interface StationStorage {
  loadStation(): Promise<Station>
  saveStation(station: Station): Promise<void>
}

export type StationChanges = {
  callsign?: string
  operatorName?: string
  qth?: string
  grid?: string
}

export class StationService implements StationManagement {
  #store: StationStorage

  constructor(store: StationStorage) {
    this.#store = store
  }

  async get(): Promise<Station> {
    return this.#store.loadStation()
  }

  async update(changes: StationChanges): Promise<Station> {
    const current = await this.#store.loadStation()
    const { callsign, operatorName, qth, grid } = changes
    const station = Station.of({
      callsign:
        callsign === undefined ? current.callsign : toCallsign(callsign),
      operatorName:
        operatorName === undefined
          ? current.operatorName
          : toText(operatorName),
      qth: qth === undefined ? current.qth : toText(qth),
      grid: grid === undefined ? current.grid : toGrid(grid)
    })
    await this.#store.saveStation(station)
    return station
  }
}

export function describeStation(station: Station): string {
  const { callsign, operatorName, qth, grid } = station
  const details = [operatorName, qth, grid && `grid ${grid}`].filter(Boolean)
  const name = `Station ${callsign}`
  return details.length ? `${name}: ${details.join(', ')}` : name
}

function toCallsign(text: string): Callsign {
  return text.trim() ? Callsign.parse(text) : Station.DEFAULT_CALLSIGN
}

function toText(text: string): string | null {
  return text.trim() || null
}

function toGrid(text: string): GridSquare | null {
  return text.trim() ? GridSquare.parse(text) : null
}
