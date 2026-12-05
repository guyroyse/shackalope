import type { FolderVault } from './folder-vault'

const STATION_FILE = 'station.json'

export class StationFileStore {
  #vault: FolderVault

  constructor(vault: FolderVault) {
    this.#vault = vault
  }

  async read(): Promise<unknown | null> {
    return this.#vault.readJSON(STATION_FILE)
  }

  async write(record: object) {
    await this.#vault.writeJSON(STATION_FILE, record)
  }
}
