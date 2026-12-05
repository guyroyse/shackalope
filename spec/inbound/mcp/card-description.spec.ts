import { describe, expect, it } from 'vitest'

import { describeCard } from '@inbound/mcp/card-description'

import type { StationJSON } from '@domain/station'
import type { Contact, QSL_Card } from '@services/qsl-card/model'

const A_STATION: StationJSON = {
  callsign: 'W1AW',
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: 'FN31pr'
}

const A_FULL_CONTACT: Contact = {
  callsign: 'K1ABC',
  operatorName: 'Alice',
  date: '2026-12-04',
  time: '14:30',
  frequency: 14.074,
  band: '20m',
  mode: 'FT8',
  rst: '-10'
}

const A_BARE_CONTACT: Contact = {
  callsign: 'K1ABC',
  operatorName: null,
  date: '2026-12-04',
  time: '14:30',
  frequency: null,
  band: null,
  mode: 'SSB',
  rst: null
}

const AN_IMAGE = { name: 'k1abc.png', uri: 'qsl-image://k1abc.png' }

const A_CARD: QSL_Card = {
  station: A_STATION,
  contact: A_FULL_CONTACT,
  remarks: 'Thanks for the contact',
  image: AN_IMAGE
}

const NO_IMAGE_NOTE = 'No card image saved yet; save one with save_qsl_image'

describe('describeCard (characterization)', () => {
  describe('with every contact detail and an image', () => {
    it('describes the route, the details and the image', () => {
      const description = describeCard(A_CARD)

      expect(description).toBe(
        'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz (20m), FT8, RST -10. Card image: k1abc.png.'
      )
    })
  })

  describe('without an image', () => {
    it('says no image is saved and how to save one', () => {
      const card = { ...A_CARD, image: null }

      const description = describeCard(card)

      expect(description).toBe(
        `QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz (20m), FT8, RST -10. ${NO_IMAGE_NOTE}.`
      )
    })
  })

  describe('with only the required contact details', () => {
    it('gives the date, time and mode alone', () => {
      const card = { ...A_CARD, contact: A_BARE_CONTACT, image: null }

      const description = describeCard(card)

      expect(description).toBe(
        `QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, SSB. ${NO_IMAGE_NOTE}.`
      )
    })
  })

  describe('with a band that is missing or empty', () => {
    it.each([{ band: null }, { band: '' }])(
      'gives the frequency alone for band "$band"',
      ({ band }) => {
        const contact = { ...A_FULL_CONTACT, band }
        const card = { ...A_CARD, contact }

        const description = describeCard(card)

        expect(description).toBe(
          'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz, FT8, RST -10. Card image: k1abc.png.'
        )
      }
    )
  })

  /* suspected bug: a frequency of 0 is falsy, so it's dropped like null */
  describe('with a frequency that is missing or zero', () => {
    it.each([{ frequency: null }, { frequency: 0 }])(
      'gives the band alone, in parentheses, for $frequency MHz',
      ({ frequency }) => {
        const contact = { ...A_FULL_CONTACT, frequency }
        const card = { ...A_CARD, contact }

        const description = describeCard(card)

        expect(description).toBe(
          'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, (20m), FT8, RST -10. Card image: k1abc.png.'
        )
      }
    )
  })

  describe('with neither a frequency nor a band', () => {
    it.each([
      { frequency: null, band: null },
      { frequency: 0, band: '' }
    ])(
      'leaves out where for $frequency MHz and band "$band"',
      ({ frequency, band }) => {
        const contact = { ...A_FULL_CONTACT, frequency, band }
        const card = { ...A_CARD, contact }

        const description = describeCard(card)

        expect(description).toBe(
          'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, FT8, RST -10. Card image: k1abc.png.'
        )
      }
    )
  })

  describe('with an empty RST', () => {
    it('leaves out the RST', () => {
      const contact = { ...A_FULL_CONTACT, rst: '' }
      const card = { ...A_CARD, contact }

      const description = describeCard(card)

      expect(description).toBe(
        'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz (20m), FT8. Card image: k1abc.png.'
      )
    })
  })

  describe('with an empty mode', () => {
    it('leaves out the mode', () => {
      const contact = { ...A_FULL_CONTACT, mode: '' }
      const card = { ...A_CARD, contact }

      const description = describeCard(card)

      expect(description).toBe(
        'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz (20m), RST -10. Card image: k1abc.png.'
      )
    })
  })

  describe('with an empty mode and no RST', () => {
    it('ends the details at where', () => {
      const contact = { ...A_FULL_CONTACT, mode: '', rst: null }
      const card = { ...A_CARD, contact }

      const description = describeCard(card)

      expect(description).toBe(
        'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz (20m). Card image: k1abc.png.'
      )
    })
  })

  describe('with an empty date and time', () => {
    it('keeps the UTC label', () => {
      const contact = { ...A_BARE_CONTACT, date: '', time: '' }
      const card = { ...A_CARD, contact }

      const description = describeCard(card)

      expect(description).toBe(
        'QSL card from W1AW to K1ABC:   UTC, SSB. Card image: k1abc.png.'
      )
    })
  })

  describe('with an image that has an empty name', () => {
    it('names the image as empty', () => {
      const card = { ...A_CARD, image: { ...AN_IMAGE, name: '' } }

      const description = describeCard(card)

      expect(description).toBe(
        'QSL card from W1AW to K1ABC: 2026-12-04 14:30 UTC, 14.074 MHz (20m), FT8, RST -10. Card image: .'
      )
    })
  })
})
