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
  #prefix: string | null
  #baseCall: string
  #suffix: string | null

  private constructor(
    prefix: string | null,
    baseCall: string,
    suffix: string | null
  ) {
    this.#prefix = prefix
    this.#baseCall = baseCall
    this.#suffix = suffix
  }

  static parse(text: unknown): Callsign {
    if (typeof text !== 'string')
      throw new Error(`a callsign must be text, not ${describeValue(text)}`)

    const trimmed = text.trim()
    if (trimmed === '') throw new Error("a callsign can't be blank")

    const parts = readParts(trimmed.toUpperCase())
    if (!parts) throw new Error(`"${trimmed}" doesn't look like a callsign`)

    return new Callsign(parts.prefix, parts.baseCall, parts.suffix)
  }

  get prefix(): string | null {
    return this.#prefix
  }

  get suffix(): string | null {
    return this.#suffix
  }

  get baseCall(): Callsign {
    return Callsign.parse(this.#baseCall)
  }

  toString(): string {
    const parts = [this.#prefix, this.#baseCall, this.#suffix]
    return parts.filter(part => part !== null).join('/')
  }

  toJSON(): string {
    return this.toString()
  }
}

function describeValue(value: unknown): string {
  if (Array.isArray(value)) return 'an array'
  if (typeof value === 'object' && value !== null) return 'an object'
  return String(value)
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
