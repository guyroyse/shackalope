import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { parseSolarXML } from '@services/band-conditions/hamqsl'

import type {
  BandConditions,
  SolarIndices
} from '@services/band-conditions/model'

const HAMQSL_URL = 'https://www.hamqsl.com/solarxml.php'
const TEN_SECONDS = 10_000
const NO_SOLARDATA = 'unexpected HamQSL response: no <solardata>'

const A_REPORT = `<?xml version="1.0" encoding="ISO-8859-1"?>
<solar>
  <solardata>
    <source url="http://www.hamqsl.com/solar.html">N0NBH</source>
    <updated> 04 Dec 2026 2130 GMT</updated>
    <solarflux>125</solarflux>
    <aindex>8</aindex>
    <kindex>2</kindex>
    <kindexnt>No Report</kindexnt>
    <xray>B2.3</xray>
    <sunspots>87</sunspots>
    <heliumline>110.5</heliumline>
    <protonflux>58</protonflux>
    <electonflux>1430</electonflux>
    <aurora>1</aurora>
    <normalization>1.99</normalization>
    <latdegree>67.5</latdegree>
    <solarwind>412.3</solarwind>
    <magneticfield>-1.2</magneticfield>
    <calculatedconditions>
      <band name="80m-40m" time="day">Fair</band>
      <band name="30m-20m" time="day">Good</band>
      <band name="17m-15m" time="day">Good</band>
      <band name="12m-10m" time="day">Poor</band>
      <band name="80m-40m" time="night">Good</band>
      <band name="30m-20m" time="night">Fair</band>
      <band name="17m-15m" time="night">Poor</band>
      <band name="12m-10m" time="night">Poor</band>
    </calculatedconditions>
    <calculatedvhfconditions>
      <phenomenon name="vhf-aurora" location="northern_hemi">Band Closed</phenomenon>
      <phenomenon name="E-Skip" location="europe">Band Closed</phenomenon>
      <phenomenon name="E-Skip" location="north_america">Band Closed</phenomenon>
      <phenomenon name="E-Skip" location="europe_6m">50MHz ES</phenomenon>
      <phenomenon name="E-Skip" location="europe_4m">Band Closed</phenomenon>
    </calculatedvhfconditions>
    <geomagfield>QUIET</geomagfield>
    <signalnoise>S0-S1</signalnoise>
    <fof2>6.2</fof2>
    <muffactor>3.0</muffactor>
    <muf>18.6</muf>
  </solardata>
</solar>`

const A_REPORTS_CONDITIONS: BandConditions = {
  source: 'N0NBH via HamQSL (hamqsl.com)',
  updated: '2026-12-04T21:30:00.000Z',
  solar: {
    solarFlux: 125,
    sunspots: 87,
    aIndex: 8,
    kIndex: 2,
    xray: 'B2.3',
    solarWind: 412.3,
    magneticField: -1.2,
    protonFlux: 58,
    electronFlux: 1430,
    aurora: 1
  },
  geomagneticField: 'Quiet',
  signalNoise: 'S0-S1',
  hf: [
    { bands: '80m-40m', day: 'Fair', night: 'Good' },
    { bands: '30m-20m', day: 'Good', night: 'Fair' },
    { bands: '17m-15m', day: 'Good', night: 'Poor' },
    { bands: '12m-10m', day: 'Poor', night: 'Poor' }
  ],
  vhf: [
    {
      phenomenon: 'Aurora',
      location: 'Northern hemisphere',
      status: 'Band Closed'
    },
    { phenomenon: 'E-skip', location: 'Europe', status: 'Band Closed' },
    { phenomenon: 'E-skip', location: 'North America', status: 'Band Closed' },
    { phenomenon: 'E-skip', location: 'Europe, 6m', status: '50MHz ES' },
    { phenomenon: 'E-skip', location: 'Europe, 4m', status: 'Band Closed' }
  ]
}

const NO_SOLAR_INDICES: SolarIndices = {
  solarFlux: null,
  sunspots: null,
  aIndex: null,
  kIndex: null,
  xray: null,
  solarWind: null,
  magneticField: null,
  protonFlux: null,
  electronFlux: null,
  aurora: null
}

const AN_XRAY_ONLY_REPORT = solarXML('<xray>B2.3</xray>')

const AN_XRAY_ONLY_REPORTS_CONDITIONS: BandConditions = {
  source: 'N0NBH via HamQSL (hamqsl.com)',
  updated: null,
  solar: { ...NO_SOLAR_INDICES, xray: 'B2.3' },
  geomagneticField: null,
  signalNoise: null,
  hf: [],
  vhf: []
}

const A_REPORT_WITHOUT_SOLARDATA = '<solar></solar>'

const START = Date.UTC(2026, 11, 4, 21, 0)
const ONE_MILLISECOND = 1
const FIVE_MINUTES = 5 * 60 * 1000
const FIFTEEN_MINUTES = 15 * 60 * 1000

describe('parseSolarXML (characterization)', () => {
  describe('with a full HamQSL report', () => {
    it('reads its conditions', () => {
      const conditions = parseSolarXML(A_REPORT)

      expect(conditions).toStrictEqual(A_REPORTS_CONDITIONS)
    })
  })

  describe('with only one solardata field', () => {
    it('reads that field and fills the rest with nulls and empty lists', () => {
      const conditions = parseSolarXML(AN_XRAY_ONLY_REPORT)

      expect(conditions).toStrictEqual(AN_XRAY_ONLY_REPORTS_CONDITIONS)
    })
  })

  describe('without a non-empty <solardata> under <solar>', () => {
    it.each([
      { case: 'an empty string', xml: '' },
      { case: 'text that is not XML', xml: 'not xml' },
      { case: 'an empty <solar>', xml: A_REPORT_WITHOUT_SOLARDATA },
      { case: 'an empty <solardata>', xml: solarXML('') },
      { case: 'a whitespace-only <solardata>', xml: solarXML(' ') },
      {
        case: 'a self-closing <solardata>',
        xml: '<solar><solardata/></solar>'
      },
      {
        case: 'a <solardata> under another root',
        xml: '<other><solardata><xray>B2.3</xray></solardata></other>'
      }
    ])('throws for $case', ({ xml }) => {
      const parse = () => parseSolarXML(xml)

      expect(parse).toThrow(new Error(NO_SOLARDATA))
    })
  })

  describe('with XML that is never closed', () => {
    it('reads it anyway', () => {
      const conditions = parseSolarXML('<solar><solardata><xray>B2.3</xray>')

      expect(conditions).toStrictEqual(AN_XRAY_ONLY_REPORTS_CONDITIONS)
    })
  })

  describe('the updated timestamp', () => {
    describe('when it matches "D MMM YYYY HHMM GMT"', () => {
      it.each([
        { text: '14 Jan 2026 2130 GMT', updated: '2026-01-14T21:30:00.000Z' },
        { text: '14 Feb 2026 2130 GMT', updated: '2026-02-14T21:30:00.000Z' },
        { text: '14 Mar 2026 2130 GMT', updated: '2026-03-14T21:30:00.000Z' },
        { text: '14 Apr 2026 2130 GMT', updated: '2026-04-14T21:30:00.000Z' },
        { text: '14 May 2026 2130 GMT', updated: '2026-05-14T21:30:00.000Z' },
        { text: '14 Jun 2026 2130 GMT', updated: '2026-06-14T21:30:00.000Z' },
        { text: '14 Jul 2026 2130 GMT', updated: '2026-07-14T21:30:00.000Z' },
        { text: '14 Aug 2026 2130 GMT', updated: '2026-08-14T21:30:00.000Z' },
        { text: '14 Sep 2026 2130 GMT', updated: '2026-09-14T21:30:00.000Z' },
        { text: '14 Oct 2026 2130 GMT', updated: '2026-10-14T21:30:00.000Z' },
        { text: '14 Nov 2026 2130 GMT', updated: '2026-11-14T21:30:00.000Z' },
        { text: '14 Dec 2026 2130 GMT', updated: '2026-12-14T21:30:00.000Z' },
        { text: '4 Jan 2027 0005 GMT', updated: '2027-01-04T00:05:00.000Z' },
        {
          text: 'at 14 Dec 2026 2130 GMT today',
          updated: '2026-12-14T21:30:00.000Z'
        }
      ])('reads "$text" as $updated', ({ text, updated }) => {
        const conditions = parseSolarXML(solarXML(`<updated>${text}</updated>`))

        expect(conditions.updated).toBe(updated)
      })
    })

    /* suspected bug: the day, hour and minute aren't range checked, so an
       impossible date or time rolls over into a later one */
    describe('when it names an impossible date or time', () => {
      it.each([
        { text: '31 Feb 2026 2130 GMT', updated: '2026-03-03T21:30:00.000Z' },
        { text: '14 Dec 2026 9999 GMT', updated: '2026-12-18T04:39:00.000Z' }
      ])('rolls "$text" over to $updated', ({ text, updated }) => {
        const conditions = parseSolarXML(solarXML(`<updated>${text}</updated>`))

        expect(conditions.updated).toBe(updated)
      })
    })

    describe('when it does not match', () => {
      it.each([
        { case: 'an unknown month', text: '14 Foo 2026 2130 GMT' },
        { case: 'a lowercase month', text: '14 dec 2026 2130 GMT' },
        { case: 'UTC instead of GMT', text: '14 Dec 2026 2130 UTC' },
        { case: 'a colon in the time', text: '14 Dec 2026 21:30 GMT' },
        { case: 'nothing', text: '' }
      ])('gives null for $case', ({ text }) => {
        const conditions = parseSolarXML(solarXML(`<updated>${text}</updated>`))

        expect(conditions.updated).toBeNull()
      })
    })

    describe('when it is missing', () => {
      it('gives null', () => {
        const conditions = parseSolarXML(AN_XRAY_ONLY_REPORT)

        expect(conditions.updated).toBeNull()
      })
    })
  })

  describe('a numeric solar index', () => {
    it.each([
      { case: 'an integer', element: '<solarflux>125</solarflux>', value: 125 },
      {
        case: 'a negative decimal',
        element: '<solarflux>-1.2</solarflux>',
        value: -1.2
      },
      {
        case: 'padded text',
        element: '<solarflux> 125 </solarflux>',
        value: 125
      },
      { case: 'zero', element: '<solarflux>0</solarflux>', value: 0 },
      {
        case: 'an exponent',
        element: '<solarflux>1e3</solarflux>',
        value: 1000
      },
      {
        case: 'hexadecimal',
        element: '<solarflux>0x10</solarflux>',
        value: 16
      },
      { case: 'a word', element: '<solarflux>abc</solarflux>', value: null },
      { case: 'NaN', element: '<solarflux>NaN</solarflux>', value: null },
      {
        case: 'Infinity',
        element: '<solarflux>Infinity</solarflux>',
        value: null
      },
      {
        case: 'whitespace',
        element: '<solarflux>  </solarflux>',
        value: null
      },
      { case: 'no text', element: '<solarflux></solarflux>', value: null },
      {
        case: 'a child element',
        element: '<solarflux><a>1</a></solarflux>',
        value: null
      },
      { case: 'no element', element: '<xray>B2.3</xray>', value: null }
    ])('reads $case as $value', ({ element, value }) => {
      const conditions = parseSolarXML(solarXML(element))

      expect(conditions.solar.solarFlux).toBe(value)
    })
  })

  describe('a text field', () => {
    it.each([
      { case: 'plain text', element: '<xray>B2.3</xray>', value: 'B2.3' },
      { case: 'padded text', element: '<xray> B2.3 </xray>', value: 'B2.3' },
      { case: 'no text', element: '<xray></xray>', value: null },
      { case: 'a self-closing element', element: '<xray/>', value: null },
      {
        case: 'a child element',
        element: '<xray><a>1</a></xray>',
        value: null
      },
      {
        case: 'an attribute',
        element: '<xray class="M">B2.3</xray>',
        value: null
      },
      {
        case: 'no element',
        element: '<signalnoise>S1</signalnoise>',
        value: null
      }
    ])('reads $case as $value', ({ element, value }) => {
      const conditions = parseSolarXML(solarXML(element))

      expect(conditions.solar.xray).toBe(value)
    })
  })

  describe('the geomagnetic field', () => {
    it.each([
      { text: 'VR QUIET', label: 'Very quiet' },
      { text: 'QUIET', label: 'Quiet' },
      { text: 'UNSETTLD', label: 'Unsettled' },
      { text: 'ACTIVE', label: 'Active' },
      { text: 'MIN STORM', label: 'Minor storm' },
      { text: 'MAJ STORM', label: 'Major storm' },
      { text: 'SEV STORM', label: 'Severe storm' },
      { text: 'quiet', label: 'quiet' },
      { text: 'STORM', label: 'STORM' },
      { text: '', label: null }
    ])('labels "$text" as $label', ({ text, label }) => {
      const conditions = parseSolarXML(
        solarXML(`<geomagfield>${text}</geomagfield>`)
      )

      expect(conditions.geomagneticField).toBe(label)
    })

    it('gives null when it is missing', () => {
      const conditions = parseSolarXML(AN_XRAY_ONLY_REPORT)

      expect(conditions.geomagneticField).toBeNull()
    })

    /* suspected bug: the label lookup is a plain object, so a field that
       names an Object.prototype member reads that member as its label */
    it('labels "constructor" with Object.prototype.constructor', () => {
      const conditions = parseSolarXML(
        solarXML('<geomagfield>constructor</geomagfield>')
      )

      expect(conditions.geomagneticField).toBe(Object.prototype.constructor)
    })
  })

  describe('the HF conditions', () => {
    it.each([
      {
        case: 'no calculatedconditions',
        element: '<xray>B2.3</xray>'
      },
      {
        case: 'an empty calculatedconditions',
        element: '<calculatedconditions></calculatedconditions>'
      },
      {
        case: 'only bands without a name',
        element: `<calculatedconditions>
          <band time="day">Good</band>
          <band name="" time="day">Good</band>
        </calculatedconditions>`
      }
    ])('gives an empty list for $case', ({ element }) => {
      const conditions = parseSolarXML(solarXML(element))

      expect(conditions.hf).toStrictEqual([])
    })

    it.each([
      {
        case: 'one band by day',
        bands: '<band name="80m-40m" time="day">Good</band>',
        hf: [{ bands: '80m-40m', day: 'Good', night: 'Unknown' }]
      },
      {
        case: 'one band by night',
        bands: '<band name="80m-40m" time="night">Fair</band>',
        hf: [{ bands: '80m-40m', day: 'Unknown', night: 'Fair' }]
      },
      {
        case: 'one band by night and by day',
        bands: `<band name="80m-40m" time="night">Poor</band>
          <band name="80m-40m" time="day">Good</band>`,
        hf: [{ bands: '80m-40m', day: 'Good', night: 'Poor' }]
      },
      {
        case: 'one band at a time other than day or night',
        bands: '<band name="80m-40m" time="dusk">Good</band>',
        hf: [{ bands: '80m-40m', day: 'Unknown', night: 'Unknown' }]
      },
      {
        case: 'one band with no time',
        bands: '<band name="80m-40m">Good</band>',
        hf: [{ bands: '80m-40m', day: 'Unknown', night: 'Unknown' }]
      },
      {
        case: 'one band with no rating',
        bands: '<band name="80m-40m" time="day"/>',
        hf: [{ bands: '80m-40m', day: 'Unknown', night: 'Unknown' }]
      },
      {
        case: 'one band with an unknown rating',
        bands: '<band name="80m-40m" time="day">Excellent</band>',
        hf: [{ bands: '80m-40m', day: 'Unknown', night: 'Unknown' }]
      },
      {
        case: 'one band with a lowercase rating',
        bands: '<band name="80m-40m" time="day">good</band>',
        hf: [{ bands: '80m-40m', day: 'Unknown', night: 'Unknown' }]
      },
      {
        case: 'one band rated twice by day, keeping the last rating',
        bands: `<band name="80m-40m" time="day">Good</band>
          <band name="80m-40m" time="day">Poor</band>`,
        hf: [{ bands: '80m-40m', day: 'Poor', night: 'Unknown' }]
      },
      {
        case: 'three bands, by day then by night',
        bands: `<band name="80m-40m" time="day">Good</band>
          <band name="30m-20m" time="day">Fair</band>
          <band name="17m-15m" time="day">Poor</band>
          <band name="17m-15m" time="night">Good</band>
          <band name="30m-20m" time="night">Poor</band>
          <band name="80m-40m" time="night">Fair</band>`,
        hf: [
          { bands: '80m-40m', day: 'Good', night: 'Fair' },
          { bands: '30m-20m', day: 'Fair', night: 'Poor' },
          { bands: '17m-15m', day: 'Poor', night: 'Good' }
        ]
      },
      {
        case: 'three bands, skipping one without a name',
        bands: `<band name="80m-40m" time="day">Good</band>
          <band time="day">Fair</band>
          <band name="30m-20m" time="day">Fair</band>
          <band name="17m-15m" time="day">Poor</band>`,
        hf: [
          { bands: '80m-40m', day: 'Good', night: 'Unknown' },
          { bands: '30m-20m', day: 'Fair', night: 'Unknown' },
          { bands: '17m-15m', day: 'Poor', night: 'Unknown' }
        ]
      }
    ])('reads $case', ({ bands, hf }) => {
      const conditions = parseSolarXML(
        solarXML(`<calculatedconditions>${bands}</calculatedconditions>`)
      )

      expect(conditions.hf).toStrictEqual(hf)
    })
  })

  describe('the VHF conditions', () => {
    it.each([
      {
        case: 'no calculatedvhfconditions',
        element: '<xray>B2.3</xray>'
      },
      {
        case: 'an empty calculatedvhfconditions',
        element: '<calculatedvhfconditions/>'
      }
    ])('gives an empty list for $case', ({ element }) => {
      const conditions = parseSolarXML(solarXML(element))

      expect(conditions.vhf).toStrictEqual([])
    })

    it.each([
      {
        case: 'the aurora phenomenon',
        phenomena:
          '<phenomenon name="vhf-aurora" location="northern_hemi">Band Closed</phenomenon>',
        vhf: [
          {
            phenomenon: 'Aurora',
            location: 'Northern hemisphere',
            status: 'Band Closed'
          }
        ]
      },
      {
        case: 'E-skip over North America',
        phenomena:
          '<phenomenon name="E-Skip" location="north_america">Band Closed</phenomenon>',
        vhf: [
          {
            phenomenon: 'E-skip',
            location: 'North America',
            status: 'Band Closed'
          }
        ]
      },
      {
        case: 'E-skip over Europe',
        phenomena:
          '<phenomenon name="E-Skip" location="europe">Band Closed</phenomenon>',
        vhf: [
          { phenomenon: 'E-skip', location: 'Europe', status: 'Band Closed' }
        ]
      },
      {
        case: 'E-skip over Europe on 6m',
        phenomena:
          '<phenomenon name="E-Skip" location="europe_6m">50MHz ES</phenomenon>',
        vhf: [
          { phenomenon: 'E-skip', location: 'Europe, 6m', status: '50MHz ES' }
        ]
      },
      {
        case: 'E-skip over Europe on 4m',
        phenomena:
          '<phenomenon name="E-Skip" location="europe_4m">70MHz ES</phenomenon>',
        vhf: [
          { phenomenon: 'E-skip', location: 'Europe, 4m', status: '70MHz ES' }
        ]
      },
      {
        case: 'an unknown phenomenon and location',
        phenomena:
          '<phenomenon name="tropo" location="south_east_asia">Open</phenomenon>',
        vhf: [
          { phenomenon: 'tropo', location: 'south east asia', status: 'Open' }
        ]
      },
      {
        case: 'a phenomenon with no name, location or status',
        phenomena: '<phenomenon class="x"/>',
        vhf: [{ phenomenon: 'Unknown', location: '', status: 'Unknown' }]
      },
      {
        case: 'a phenomenon with an empty name and location',
        phenomena: '<phenomenon name="" location="">Open</phenomenon>',
        vhf: [{ phenomenon: '', location: '', status: 'Open' }]
      },
      {
        case: 'three phenomena',
        phenomena: `<phenomenon name="vhf-aurora" location="northern_hemi">Band Closed</phenomenon>
          <phenomenon name="E-Skip" location="europe">High MUF</phenomenon>
          <phenomenon name="tropo" location="pacific">Open</phenomenon>`,
        vhf: [
          {
            phenomenon: 'Aurora',
            location: 'Northern hemisphere',
            status: 'Band Closed'
          },
          { phenomenon: 'E-skip', location: 'Europe', status: 'High MUF' },
          { phenomenon: 'tropo', location: 'pacific', status: 'Open' }
        ]
      }
    ])('reads $case', ({ phenomena, vhf }) => {
      const conditions = parseSolarXML(
        solarXML(
          `<calculatedvhfconditions>${phenomena}</calculatedvhfconditions>`
        )
      )

      expect(conditions.vhf).toStrictEqual(vhf)
    })

    /* suspected bug: an element with no attributes parses as a bare string,
       so its text is lost along with the missing name and location */
    it('loses the status of a phenomenon with no attributes', () => {
      const conditions = parseSolarXML(
        solarXML(
          '<calculatedvhfconditions><phenomenon>Open</phenomenon></calculatedvhfconditions>'
        )
      )

      expect(conditions.vhf).toStrictEqual([
        { phenomenon: 'Unknown', location: '', status: 'Unknown' }
      ])
    })

    /* suspected bug: the label lookups are plain objects, so a name or
       location that names an Object.prototype member reads that member */
    it('labels Object.prototype member names with the members', () => {
      const conditions = parseSolarXML(
        solarXML(
          '<calculatedvhfconditions><phenomenon name="constructor" location="toString">Open</phenomenon></calculatedvhfconditions>'
        )
      )

      expect(conditions.vhf).toStrictEqual([
        {
          phenomenon: Object.prototype.constructor,
          location: Object.prototype.toString,
          status: 'Open'
        }
      ])
    })
  })
})

describe('fetchBandConditions (characterization)', () => {
  const fetchStub = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(START)
    fetchStub.mockReset()
    vi.stubGlobal('fetch', fetchStub)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('on its first call', () => {
    it('fetches the HamQSL URL with a timeout signal', async () => {
      const timeoutSignal = new AbortController().signal
      vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal)
      fetchStub.mockResolvedValue(anOK_Response(A_REPORT))
      const { fetchBandConditions } = await loadHamQSL()

      await fetchBandConditions()

      expect(fetchStub).toHaveBeenCalledWith(HAMQSL_URL, {
        signal: timeoutSignal
      })
    })

    it('times the request out after ten seconds', async () => {
      const timeout = vi
        .spyOn(AbortSignal, 'timeout')
        .mockReturnValue(new AbortController().signal)
      fetchStub.mockResolvedValue(anOK_Response(A_REPORT))
      const { fetchBandConditions } = await loadHamQSL()

      await fetchBandConditions()

      expect(timeout).toHaveBeenCalledWith(TEN_SECONDS)
    })

    it('resolves to the parsed conditions', async () => {
      fetchStub.mockResolvedValue(anOK_Response(AN_XRAY_ONLY_REPORT))
      const { fetchBandConditions } = await loadHamQSL()

      const conditions = await fetchBandConditions()

      expect(conditions).toStrictEqual(AN_XRAY_ONLY_REPORTS_CONDITIONS)
    })
  })

  describe('when HamQSL responds with an error status', () => {
    it.each([
      {
        status: 503,
        statusText: 'Service Unavailable',
        message: 'HamQSL responded 503 Service Unavailable'
      },
      { status: 404, statusText: '', message: 'HamQSL responded 404 ' }
    ])('rejects with "$message"', async ({ status, statusText, message }) => {
      fetchStub.mockResolvedValue(new Response('oops', { status, statusText }))
      const { fetchBandConditions } = await loadHamQSL()

      const fetching = fetchBandConditions()

      await expect(fetching).rejects.toThrow(new Error(message))
    })

    it('fetches again on the next call', async () => {
      fetchStub
        .mockResolvedValueOnce(
          new Response('oops', { status: 503, statusText: 'Down' })
        )
        .mockResolvedValue(anOK_Response(A_REPORT))
      const { fetchBandConditions } = await loadHamQSL()
      await fetchBandConditions().catch(() => null)

      await fetchBandConditions()

      expect(fetchStub).toHaveBeenCalledTimes(2)
    })
  })

  describe('when the fetch itself rejects', () => {
    it.each([
      { error: new DOMException('timed out', 'TimeoutError') },
      { error: new TypeError('fetch failed') }
    ])('rejects with the same $error.name', async ({ error }) => {
      fetchStub.mockRejectedValue(error)
      const { fetchBandConditions } = await loadHamQSL()

      const fetching = fetchBandConditions()

      await expect(fetching).rejects.toBe(error)
    })
  })

  describe('when the response has no <solardata>', () => {
    it('rejects', async () => {
      fetchStub.mockResolvedValue(anOK_Response(A_REPORT_WITHOUT_SOLARDATA))
      const { fetchBandConditions } = await loadHamQSL()

      const fetching = fetchBandConditions()

      await expect(fetching).rejects.toThrow(new Error(NO_SOLARDATA))
    })

    it('fetches again on the next call', async () => {
      fetchStub
        .mockResolvedValueOnce(anOK_Response(A_REPORT_WITHOUT_SOLARDATA))
        .mockResolvedValue(anOK_Response(A_REPORT))
      const { fetchBandConditions } = await loadHamQSL()
      await fetchBandConditions().catch(() => null)

      await fetchBandConditions()

      expect(fetchStub).toHaveBeenCalledTimes(2)
    })
  })

  describe('after a successful fetch', () => {
    describe('when called again just before 15 minutes have passed', () => {
      it('does not fetch again', async () => {
        fetchStub.mockImplementation(async () => anOK_Response(A_REPORT))
        const { fetchBandConditions } = await loadHamQSL()
        await fetchBandConditions()
        vi.setSystemTime(START + FIFTEEN_MINUTES - ONE_MILLISECOND)

        await fetchBandConditions()

        expect(fetchStub).toHaveBeenCalledTimes(1)
      })

      it('resolves to the same conditions object', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(A_REPORT))
          .mockResolvedValue(anOK_Response(AN_XRAY_ONLY_REPORT))
        const { fetchBandConditions } = await loadHamQSL()
        const first = await fetchBandConditions()
        vi.setSystemTime(START + FIFTEEN_MINUTES - ONE_MILLISECOND)

        const second = await fetchBandConditions()

        expect(second).toBe(first)
      })
    })

    describe('when called again once 15 minutes have passed', () => {
      it('fetches again', async () => {
        fetchStub.mockImplementation(async () => anOK_Response(A_REPORT))
        const { fetchBandConditions } = await loadHamQSL()
        await fetchBandConditions()
        vi.setSystemTime(START + FIFTEEN_MINUTES)

        await fetchBandConditions()

        expect(fetchStub).toHaveBeenCalledTimes(2)
      })

      it('resolves to the newly fetched conditions', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(A_REPORT))
          .mockResolvedValue(anOK_Response(AN_XRAY_ONLY_REPORT))
        const { fetchBandConditions } = await loadHamQSL()
        await fetchBandConditions()
        vi.setSystemTime(START + FIFTEEN_MINUTES)

        const conditions = await fetchBandConditions()

        expect(conditions).toStrictEqual(AN_XRAY_ONLY_REPORTS_CONDITIONS)
      })

      it('rejects rather than falling back when the fetch fails', async () => {
        const error = new TypeError('fetch failed')
        fetchStub
          .mockResolvedValueOnce(anOK_Response(A_REPORT))
          .mockRejectedValue(error)
        const { fetchBandConditions } = await loadHamQSL()
        await fetchBandConditions()
        vi.setSystemTime(START + FIFTEEN_MINUTES)

        const fetching = fetchBandConditions()

        await expect(fetching).rejects.toBe(error)
      })
    })

    describe('when the response arrived after the request began', () => {
      it('times the 15 minutes from when it arrived', async () => {
        fetchStub.mockImplementation(async () => {
          vi.setSystemTime(START + FIVE_MINUTES)
          return anOK_Response(A_REPORT)
        })
        const { fetchBandConditions } = await loadHamQSL()
        await fetchBandConditions()
        vi.setSystemTime(START + FIFTEEN_MINUTES)

        await fetchBandConditions()

        expect(fetchStub).toHaveBeenCalledTimes(1)
      })
    })
  })
})

function solarXML(solardata: string): string {
  return `<solar><solardata>${solardata}</solardata></solar>`
}

function anOK_Response(xml: string): Response {
  return new Response(xml, { status: 200, statusText: 'OK' })
}

async function loadHamQSL() {
  return await import('@services/band-conditions/hamqsl')
}
