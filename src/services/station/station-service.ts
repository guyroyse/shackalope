import { applyStationUpdate, DEFAULT_STATION } from './model'
import type { Station, StationUpdate } from './model'

/* what StationService needs from storage */
export type StationStorage = {
  read(): Promise<unknown>
  write(record: object): Promise<void>
}

export class StationService {
  #store: StationStorage

  constructor(store: StationStorage) {
    this.#store = store
  }

  async get(): Promise<Station> {
    const record = await this.#store.read()
    if (typeof record !== 'object' || record === null) return DEFAULT_STATION

    return { ...DEFAULT_STATION, ...(record as Partial<Station>) }
  }

  async update(update: StationUpdate): Promise<Station> {
    const station = applyStationUpdate(await this.get(), update)
    await this.#store.write(station)
    return station
  }
}
