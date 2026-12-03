type Role = 'prefix' | 'baseCall' | 'suffix'

type Parts = {
  prefix: string | null
  baseCall: string
  suffix: string | null
}

const AFFIX = /^[A-Z0-9]{1,4}$/
const BASE_CALL =
  /^(?:[BFGIKMNRW]|[A-Z][A-Z0-9]|[1-9][A-Z]{1,2})\d[A-Z0-9]*[A-Z]$/
const BASE_CALL_MAX_LENGTH = 10

/* sorting is stable, so when two readings' base calls are the same length,
   the earlier one here wins: the first part is read as the prefix */
const READINGS: Role[][] = [
  ['baseCall'],
  ['prefix', 'baseCall'],
  ['baseCall', 'suffix'],
  ['prefix', 'baseCall', 'suffix']
]

const ROLE_FITS: Record<Role, (part: string) => boolean> = {
  prefix: isAffix,
  baseCall: isBaseCall,
  suffix: isAffix
}

export class Callsign {
  #text: string
  #parts: Parts

  private constructor(text: string, parts: Parts) {
    this.#text = text
    this.#parts = parts
  }

  static parse(text: string): Callsign {
    const trimmed = text.trim()
    if (trimmed === '') throw new Error("a callsign can't be blank")

    const normalized = trimmed.toUpperCase()
    const parts = readParts(normalized)
    if (!parts) throw new Error(`"${trimmed}" doesn't look like a callsign`)

    return new Callsign(normalized, parts)
  }

  get prefix(): string | null {
    return this.#parts.prefix
  }

  get suffix(): string | null {
    return this.#parts.suffix
  }

  get baseCall(): Callsign {
    return Callsign.parse(this.#parts.baseCall)
  }

  toString(): string {
    return this.#text
  }

  toJSON(): string {
    return this.#text
  }
}

function readParts(text: string): Parts | undefined {
  const parts = text.split('/')
  const fittingRoles = READINGS.filter(roles => fitsReading(parts, roles))
  const readings = fittingRoles.map(roles => assignRoles(parts, roles))
  return readings.sort(byLongestBaseCall)[0]
}

function fitsReading(parts: string[], roles: Role[]): boolean {
  return (
    roles.length === parts.length &&
    roles.every((role, index) => ROLE_FITS[role](parts[index]))
  )
}

function assignRoles(parts: string[], roles: Role[]): Parts {
  const partFor = (role: Role) => parts[roles.indexOf(role)] ?? null
  return {
    prefix: partFor('prefix'),
    baseCall: parts[roles.indexOf('baseCall')],
    suffix: partFor('suffix')
  }
}

function byLongestBaseCall(first: Parts, second: Parts): number {
  return second.baseCall.length - first.baseCall.length
}

function isAffix(part: string): boolean {
  return AFFIX.test(part)
}

function isBaseCall(part: string): boolean {
  return part.length <= BASE_CALL_MAX_LENGTH && BASE_CALL.test(part)
}
