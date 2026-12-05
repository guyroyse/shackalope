import { Station } from '@domain/station'

import type { FolderVault } from './folder-vault'

const STATION_FILE = 'station.json'

export class StationFileStore {
  #vault: FolderVault

  constructor(vault: FolderVault) {
    this.#vault = vault
  }

  async loadStation(): Promise<Station> {
    return Station.fromJSON(await this.#vault.readJSON(STATION_FILE))
  }

  async saveStation(station: Station): Promise<void> {
    await this.#vault.writeJSON(STATION_FILE, station)
  }
}
