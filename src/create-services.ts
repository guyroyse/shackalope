import { BandActivityService } from '@services/band-activity/band-activity-service'
import { BandConditionsService } from '@services/band-conditions/band-conditions-service'
import { CardImageService } from '@services/qsl-card/card-image-service'
import type { Services } from '@services/services'
import { SolarImageService } from '@services/solar-images/solar-image-service'
import { StationService } from '@services/station/station-service'
import { HamQSL_Source } from '@sources/hamqsl-source'
import { PSKReporterFeed } from '@sources/pskreporter-feed'
import { SDO_ImageSource } from '@sources/sdo-image-source'
import { WebImageSource } from '@sources/web-image-source'
import { CardImageFileStore } from '@stores/card-image-file-store'
import type { FolderVault } from '@stores/folder-vault'
import { StationFileStore } from '@stores/station-file-store'

/* wires the core's services to their outbound adapters, with every store
   in one vault */
export function createServices(vault: FolderVault): Services {
  const station = new StationService(new StationFileStore(vault))

  return {
    station,
    cardImages: new CardImageService(
      new CardImageFileStore(vault),
      new WebImageSource(),
      Math.random
    ),
    bandActivity: new BandActivityService(
      station,
      new PSKReporterFeed(),
      Date.now
    ),
    bandConditions: new BandConditionsService(new HamQSL_Source(), Date.now),
    solarImages: new SolarImageService(new SDO_ImageSource(), Date.now)
  }
}
