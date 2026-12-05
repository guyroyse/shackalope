import { describe, expect, it } from 'vitest'

import { buildContact } from '@services/qsl-card/contact'

import type { ContactDetails } from '@services/qsl-card/model'

const NOW = new Date('2021-06-15T14:30:45.678Z')
const JUST_BEFORE_MIDNIGHT = new Date('2026-12-31T23:59:59.999Z')

const BARE_DETAILS: ContactDetails = { callsign: 'K1ABC', mode: 'FT8' }

const FULL_DETAILS: ContactDetails = {
  callsign: 'K1ABC',
  operatorName: 'Alice',
  date: '2025-01-02',
  time: '03:04',
  frequency: 14.074,
  band: '20m',
  mode: 'FT8',
  rst: '-10'
}

describe('buildContact', () => {
  describe('with every detail', () => {
    it('keeps every detail as given', () => {
      const contact = buildContact(FULL_DETAILS, NOW)

      expect(contact).toEqual({
        callsign: 'K1ABC',
        operatorName: 'Alice',
        date: '2025-01-02',
        time: '03:04',
        frequency: 14.074,
        band: '20m',
        mode: 'FT8',
        rst: '-10'
      })
    })
  })

  describe('with only the required details', () => {
    it('fills in the date and time from now, nulls and no report', () => {
      const contact = buildContact(BARE_DETAILS, NOW)

      expect(contact).toEqual({
        callsign: 'K1ABC',
        operatorName: null,
        date: '2021-06-15',
        time: '14:30',
        frequency: null,
        band: null,
        mode: 'FT8',
        rst: null
      })
    })
  })

  describe('with now just before midnight UTC', () => {
    it('takes the date and time from now in UTC, cut not rounded', () => {
      const contact = buildContact(BARE_DETAILS, JUST_BEFORE_MIDNIGHT)

      expect([contact.date, contact.time]).toEqual(['2026-12-31', '23:59'])
    })
  })

  describe('with an empty date and time', () => {
    it('keeps them empty', () => {
      const details = { ...BARE_DETAILS, date: '', time: '' }

      const contact = buildContact(details, NOW)

      expect([contact.date, contact.time]).toEqual(['', ''])
    })
  })

  describe('with a callsign that is padded and lowercase', () => {
    it.each(['  k1abc  ', 'k1AbC', '\tk1abc\n'])(
      'trims and uppercases "%s"',
      callsign => {
        const details = { ...BARE_DETAILS, callsign }

        const contact = buildContact(details, NOW)

        expect(contact.callsign).toBe('K1ABC')
      }
    )
  })

  describe('with a callsign that has a prefix and a suffix', () => {
    it('gives the whole callsign, trimmed and uppercased', () => {
      const details = { ...BARE_DETAILS, callsign: ' ve3/k1abc/p ' }

      const contact = buildContact(details, NOW)

      expect(contact.callsign).toBe('VE3/K1ABC/P')
    })
  })

  describe('with an empty or blank callsign', () => {
    it.each(['', '   ', '\t\n'])('throws for "%s"', callsign => {
      const details = { ...BARE_DETAILS, callsign }

      const building = () => buildContact(details, NOW)

      expect(building).toThrow(new Error("a callsign can't be blank"))
    })
  })

  describe('with a callsign that is not a callsign', () => {
    it.each([
      { callsign: 'hello', trimmed: 'hello' },
      { callsign: '  k1-abc  ', trimmed: 'k1-abc' },
      { callsign: 'K1ABC/W1/X/Y', trimmed: 'K1ABC/W1/X/Y' }
    ])('throws naming "$trimmed" for "$callsign"', ({ callsign, trimmed }) => {
      const details = { ...BARE_DETAILS, callsign }

      const building = () => buildContact(details, NOW)

      expect(building).toThrow(
        new Error(`"${trimmed}" doesn't look like a callsign`)
      )
    })
  })

  describe('with an empty operator name', () => {
    it('keeps it empty', () => {
      const details = { ...BARE_DETAILS, operatorName: '' }

      const contact = buildContact(details, NOW)

      expect(contact.operatorName).toBe('')
    })
  })

  describe('with a frequency and no band', () => {
    it.each([
      { frequency: 14.074, band: '20m' },
      { frequency: 7.0, band: '40m' },
      { frequency: 146.52, band: '2m' }
    ])('infers $band for $frequency MHz', ({ frequency, band }) => {
      const details = { ...BARE_DETAILS, frequency }

      const contact = buildContact(details, NOW)

      expect([contact.frequency, contact.band]).toEqual([frequency, band])
    })

    it.each([1.79, 11, 0, -14.074])(
      'keeps the frequency and gives no band for %s MHz',
      frequency => {
        const details = { ...BARE_DETAILS, frequency }

        const contact = buildContact(details, NOW)

        expect([contact.frequency, contact.band]).toEqual([frequency, null])
      }
    )
  })

  describe('with a band and a frequency in another band', () => {
    it('keeps the band as given', () => {
      const details = { ...BARE_DETAILS, frequency: 7.074, band: '20m' }

      const contact = buildContact(details, NOW)

      expect(contact.band).toBe('20m')
    })
  })

  describe('with an empty band and a frequency', () => {
    it('keeps the band empty', () => {
      const details = { ...BARE_DETAILS, frequency: 14.074, band: '' }

      const contact = buildContact(details, NOW)

      expect(contact.band).toBe('')
    })
  })

  describe('with a band and no frequency', () => {
    it('keeps the band as given', () => {
      const details = { ...BARE_DETAILS, band: 'anything' }

      const contact = buildContact(details, NOW)

      expect([contact.frequency, contact.band]).toEqual([null, 'anything'])
    })
  })

  describe('with a mode and no RST', () => {
    it.each([
      { given: 'SSB', mode: 'SSB', rst: '59' },
      { given: 'USB', mode: 'USB', rst: '59' },
      { given: 'LSB', mode: 'LSB', rst: '59' },
      { given: 'AM', mode: 'AM', rst: '59' },
      { given: 'FM', mode: 'FM', rst: '59' },
      { given: 'ssb', mode: 'SSB', rst: '59' },
      { given: 'CW', mode: 'CW', rst: '599' },
      { given: 'RTTY', mode: 'RTTY', rst: '599' },
      { given: '  cw  ', mode: 'CW', rst: '599' },
      { given: 'Rtty', mode: 'RTTY', rst: '599' }
    ])(
      'gives mode $mode and RST $rst for mode "$given"',
      ({ given, mode, rst }) => {
        const details = { ...BARE_DETAILS, mode: given }

        const contact = buildContact(details, NOW)

        expect([contact.mode, contact.rst]).toEqual([mode, rst])
      }
    )

    it.each([
      { given: 'FT8', mode: 'FT8' },
      { given: 'psk31', mode: 'PSK31' },
      { given: 's sb', mode: 'S SB' },
      { given: '   ', mode: '' },
      { given: '', mode: '' }
    ])('gives mode "$mode" and no RST for mode "$given"', ({ given, mode }) => {
      const details = { ...BARE_DETAILS, mode: given }

      const contact = buildContact(details, NOW)

      expect([contact.mode, contact.rst]).toEqual([mode, null])
    })
  })

  describe('with an RST', () => {
    it.each([
      { mode: 'SSB', rst: '57' },
      { mode: 'CW', rst: '579' },
      { mode: 'FT8', rst: '-10' },
      { mode: 'SSB', rst: '' }
    ])('keeps RST "$rst" for mode $mode', ({ mode, rst }) => {
      const details = { ...BARE_DETAILS, mode, rst }

      const contact = buildContact(details, NOW)

      expect(contact.rst).toBe(rst)
    })
  })

  describe('with an RST that is padded and lowercase', () => {
    it('keeps it as given', () => {
      const details = { ...BARE_DETAILS, rst: ' 5nn ' }

      const contact = buildContact(details, NOW)

      expect(contact.rst).toBe(' 5nn ')
    })
  })
})
