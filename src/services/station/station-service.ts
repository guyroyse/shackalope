import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'

/* what StationService needs from storage */
export type StationStorage = {
  read(): Promise<unknown>
  write(record: object): Promise<void>
}

export type StationChanges = {
  callsign?: string
  operatorName?: string
  qth?: string
  grid?: string
}

const DEFAULT_CALLSIGN = 'N0CALL'

export class StationService {
  #store: StationStorage

  constructor(store: StationStorage) {
    this.#store = store
  }

  async get(): Promise<Station> {
    return Station.fromJSON(await this.#store.read())
  }

  async update(changes: StationChanges): Promise<Station> {
    const current = await this.get()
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
    await this.#store.write(station.toJSON())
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
  return Callsign.parse(text.trim() || DEFAULT_CALLSIGN)
}

function toText(text: string): string | null {
  return text.trim() || null
}

function toGrid(text: string): GridSquare | null {
  return text.trim() ? GridSquare.parse(text) : null
}
