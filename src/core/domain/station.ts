import { Callsign } from './callsign'
import { GridSquare } from './grid-square'

export type StationJSON = {
  callsign: string
  operatorName: string | null
  qth: string | null
  grid: string | null
}

type StationFields = {
  callsign: Callsign
  operatorName: string | null
  qth: string | null
  grid: GridSquare | null
}

const EXTENDED_LOCATOR = /^(\S{6})\d{2}(?:[A-X]{2})?$/i

export class Station {
  #callsign: Callsign
  #operatorName: string | null
  #qth: string | null
  #grid: GridSquare | null

  static readonly DEFAULT_CALLSIGN = Callsign.parse('N0CALL')

  private constructor(fields: StationFields) {
    this.#callsign = fields.callsign
    this.#operatorName = fields.operatorName
    this.#qth = fields.qth
    this.#grid = fields.grid
  }

  static of(fields: StationFields): Station {
    return new Station(fields)
  }

  static fromJSON(data: unknown): Station {
    const record = fieldsOf(data)
    return new Station({
      callsign: readCallsign(record.callsign),
      operatorName: readText(record.operatorName),
      qth: readText(record.qth),
      grid: readGrid(record.grid)
    })
  }

  get callsign(): Callsign {
    return this.#callsign
  }

  get operatorName(): string | null {
    return this.#operatorName
  }

  get qth(): string | null {
    return this.#qth
  }

  get grid(): GridSquare | null {
    return this.#grid
  }

  toJSON(): StationJSON {
    return {
      callsign: this.#callsign.toString(),
      operatorName: this.#operatorName,
      qth: this.#qth,
      grid: this.#grid?.toString() ?? null
    }
  }
}

/* Object() wraps primitives and turns null and undefined into an empty
   object, so reading a field from anything but an array is safe */
function fieldsOf(data: unknown): Record<string, unknown> {
  return Array.isArray(data) ? {} : Object(data)
}

function readCallsign(value: unknown): Callsign {
  try {
    return Callsign.parse(trimmedText(value))
  } catch {
    return Station.DEFAULT_CALLSIGN
  }
}

function readText(value: unknown): string | null {
  return trimmedText(value) || null
}

/* GridSquare.parse validates the first six characters, so the locator
   pattern only has to check the extended square and subsquare after them */
function readGrid(value: unknown): GridSquare | null {
  const text = trimmedText(value)
  const locator = EXTENDED_LOCATOR.exec(text)
  try {
    return GridSquare.parse(locator ? locator[1] : text)
  } catch {
    return null
  }
}

function trimmedText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export type StationChanges = {
  callsign?: string
  operatorName?: string
  qth?: string
  grid?: string
}
