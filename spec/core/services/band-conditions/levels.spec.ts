import { describe, expect, it } from 'vitest'

import {
  readA_Index,
  readBz,
  readGeomagneticField,
  readKIndex,
  readSolarWind,
  readXray
} from '@services/band-conditions/levels'

import type { Reading } from '@services/band-conditions/levels'

const QUIET: Reading = { level: 'quiet', note: null }

const ACTIVE: Reading = { level: 'warn', note: 'active' }
const STORM: Reading = { level: 'alert', note: 'storm' }

const SOUTH_WARNING: Reading = { level: 'warn', note: 'south' }
const SOUTH_ALERT: Reading = { level: 'alert', note: 'south' }

const FAST_WARNING: Reading = { level: 'warn', note: 'fast' }
const FAST_ALERT: Reading = { level: 'alert', note: 'fast' }

const FLARE_WARNING: Reading = { level: 'warn', note: 'flare' }
const FLARE_ALERT: Reading = { level: 'alert', note: 'flare' }

const UNNOTED_WARNING: Reading = { level: 'warn', note: null }
const UNNOTED_ALERT: Reading = { level: 'alert', note: null }

describe('readKIndex (characterization)', () => {
  describe('with no K index, or one below 4', () => {
    it.each([
      { kIndex: null },
      { kIndex: NaN },
      { kIndex: -1 },
      { kIndex: 0 },
      { kIndex: 3 },
      { kIndex: 3.99 }
    ])('reads $kIndex as quiet', ({ kIndex }) => {
      const reading = readKIndex(kIndex)

      expect(reading).toStrictEqual(QUIET)
    })
  })

  describe('with a K index from 4 to just below 5', () => {
    it.each([{ kIndex: 4 }, { kIndex: 4.99 }])(
      'reads $kIndex as active',
      ({ kIndex }) => {
        const reading = readKIndex(kIndex)

        expect(reading).toStrictEqual(ACTIVE)
      }
    )
  })

  describe('with a K index of 5 or more', () => {
    it.each([{ kIndex: 5 }, { kIndex: 9 }])(
      'reads $kIndex as a storm',
      ({ kIndex }) => {
        const reading = readKIndex(kIndex)

        expect(reading).toStrictEqual(STORM)
      }
    )
  })
})

describe('readA_Index (characterization)', () => {
  describe('with no A index, or one below 16', () => {
    it.each([
      { aIndex: null },
      { aIndex: NaN },
      { aIndex: -1 },
      { aIndex: 0 },
      { aIndex: 15.99 }
    ])('reads $aIndex as quiet', ({ aIndex }) => {
      const reading = readA_Index(aIndex)

      expect(reading).toStrictEqual(QUIET)
    })
  })

  describe('with an A index from 16 to just below 30', () => {
    it.each([{ aIndex: 16 }, { aIndex: 29.99 }])(
      'reads $aIndex as active',
      ({ aIndex }) => {
        const reading = readA_Index(aIndex)

        expect(reading).toStrictEqual(ACTIVE)
      }
    )
  })

  describe('with an A index of 30 or more', () => {
    it.each([{ aIndex: 30 }, { aIndex: 400 }])(
      'reads $aIndex as a storm',
      ({ aIndex }) => {
        const reading = readA_Index(aIndex)

        expect(reading).toStrictEqual(STORM)
      }
    )
  })
})

describe('readBz (characterization)', () => {
  describe('with no Bz, or one above -5', () => {
    it.each([{ bz: null }, { bz: NaN }, { bz: 10 }, { bz: 0 }, { bz: -4.99 }])(
      'reads $bz as quiet',
      ({ bz }) => {
        const reading = readBz(bz)

        expect(reading).toStrictEqual(QUIET)
      }
    )
  })

  describe('with a Bz from -5 to just above -10', () => {
    it.each([{ bz: -5 }, { bz: -9.99 }])(
      'warns that $bz is south',
      ({ bz }) => {
        const reading = readBz(bz)

        expect(reading).toStrictEqual(SOUTH_WARNING)
      }
    )
  })

  describe('with a Bz of -10 or less', () => {
    it.each([{ bz: -10 }, { bz: -50 }])(
      'alerts that $bz is south',
      ({ bz }) => {
        const reading = readBz(bz)

        expect(reading).toStrictEqual(SOUTH_ALERT)
      }
    )
  })
})

describe('readSolarWind (characterization)', () => {
  describe('with no solar wind, or one below 500', () => {
    it.each([
      { solarWind: null },
      { solarWind: NaN },
      { solarWind: -1 },
      { solarWind: 0 },
      { solarWind: 499.99 }
    ])('reads $solarWind as quiet', ({ solarWind }) => {
      const reading = readSolarWind(solarWind)

      expect(reading).toStrictEqual(QUIET)
    })
  })

  describe('with a solar wind from 500 to just below 700', () => {
    it.each([{ solarWind: 500 }, { solarWind: 699.99 }])(
      'warns that $solarWind is fast',
      ({ solarWind }) => {
        const reading = readSolarWind(solarWind)

        expect(reading).toStrictEqual(FAST_WARNING)
      }
    )
  })

  describe('with a solar wind of 700 or more', () => {
    it.each([{ solarWind: 700 }, { solarWind: 1500 }])(
      'alerts that $solarWind is fast',
      ({ solarWind }) => {
        const reading = readSolarWind(solarWind)

        expect(reading).toStrictEqual(FAST_ALERT)
      }
    )
  })
})

describe('readXray (characterization)', () => {
  describe('without an M or X class at the start', () => {
    it.each([
      { xray: null },
      { xray: '' },
      { xray: 'A1.0' },
      { xray: 'B2.3' },
      { xray: 'C5.0' },
      { xray: 'Z1.0' },
      { xray: '1M' },
      { xray: ' M1.2' }
    ])('reads "$xray" as quiet', ({ xray }) => {
      const reading = readXray(xray)

      expect(reading).toStrictEqual(QUIET)
    })
  })

  describe('with an M class at the start', () => {
    it.each([{ xray: 'M1.2' }, { xray: 'm1.2' }, { xray: 'MX' }])(
      'warns of a flare for "$xray"',
      ({ xray }) => {
        const reading = readXray(xray)

        expect(reading).toStrictEqual(FLARE_WARNING)
      }
    )
  })

  describe('with an X class at the start', () => {
    it.each([
      { xray: 'X9.3' },
      { xray: 'x2.0' },
      { xray: 'X' },
      { xray: 'XM' }
    ])('alerts of a flare for "$xray"', ({ xray }) => {
      const reading = readXray(xray)

      expect(reading).toStrictEqual(FLARE_ALERT)
    })
  })
})

describe('readGeomagneticField (characterization)', () => {
  describe('without an active or storm label', () => {
    it.each([
      { field: null },
      { field: '' },
      { field: 'Very quiet' },
      { field: 'Quiet' },
      { field: 'Unsettled' },
      { field: 'ACTIVE' },
      { field: 'active' },
      { field: 'MIN STORM' },
      { field: 'null' }
    ])('reads "$field" as quiet', ({ field }) => {
      const reading = readGeomagneticField(field)

      expect(reading).toStrictEqual(QUIET)
    })
  })

  describe('with the Active label', () => {
    it('warns with no note', () => {
      const reading = readGeomagneticField('Active')

      expect(reading).toStrictEqual(UNNOTED_WARNING)
    })
  })

  describe('with a storm label', () => {
    it.each([
      { field: 'Minor storm' },
      { field: 'Major storm' },
      { field: 'Severe storm' }
    ])('alerts with no note for "$field"', ({ field }) => {
      const reading = readGeomagneticField(field)

      expect(reading).toStrictEqual(UNNOTED_ALERT)
    })
  })

  /* suspected bug: the level lookup is a plain object, so a label that names
     an Object.prototype member reads that member as the level */
  describe('with a label that names an Object.prototype member', () => {
    it.each([
      { field: 'constructor', member: Object.prototype.constructor },
      { field: 'toString', member: Object.prototype.toString }
    ])('uses the member as the level for "$field"', ({ field, member }) => {
      const reading = readGeomagneticField(field)

      expect(reading.level).toBe(member)
    })

    it('gives no note', () => {
      const reading = readGeomagneticField('constructor')

      expect(reading.note).toBeNull()
    })
  })
})

describe('the quiet reading (characterization)', () => {
  it.each([
    { reader: 'readKIndex', read: () => readKIndex(null) },
    { reader: 'readA_Index', read: () => readA_Index(null) },
    { reader: 'readBz', read: () => readBz(null) },
    { reader: 'readSolarWind', read: () => readSolarWind(null) },
    { reader: 'readXray', read: () => readXray(null) },
    { reader: 'readGeomagneticField', read: () => readGeomagneticField(null) }
  ])('is the same object from $reader as from readKIndex', ({ read }) => {
    const reading = read()

    expect(reading).toBe(readKIndex(null))
  })
})
