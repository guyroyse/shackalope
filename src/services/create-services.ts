import { CardImageFileStore } from '@stores/card-image-file-store'
import type { FolderVault } from '@stores/folder-vault'
import { StationFileStore } from '@stores/station-file-store'

import { BandActivityService } from './band-activity/band-activity-service'
import { CardImageService } from './qsl-card/card-images'
import { StationService } from './station/station-service'

/* the services that keep state, wired to their stores in one vault */
export type Services = {
  station: StationService
  cardImages: CardImageService
  bandActivity: BandActivityService
}

export function createServices(vault: FolderVault): Services {
  const station = new StationService(new StationFileStore(vault))

  return {
    station,
    cardImages: new CardImageService(new CardImageFileStore(vault)),
    bandActivity: new BandActivityService(station)
  }
}
