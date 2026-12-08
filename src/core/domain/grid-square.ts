const GRID_SQUARE =
  /^([A-Ra-r]{2})([0-9]{2}(?:[A-Xa-x]{2}(?:[0-9]{2}(?:[A-Xa-x]{2})?)?)?)$/
const FIELD_LENGTH = 2
const SQUARE_LENGTH = 4
const SUBSQUARE_LENGTH = 6

export class GridSquare {
  #text: string

  private constructor(text: string) {
    this.#text = text
  }

  static parse(text: string): GridSquare {
    const trimmed = text.trim()
    if (trimmed === '') throw new Error("a grid square can't be blank")

    const match = GRID_SQUARE.exec(trimmed)
    if (!match) throw new Error(`"${trimmed}" doesn't look like a grid square`)

    const [, field, rest] = match
    return new GridSquare(`${field.toUpperCase()}${rest.toLowerCase()}`)
  }

  get field(): string {
    return this.#text.slice(0, FIELD_LENGTH)
  }

  get square(): GridSquare {
    return new GridSquare(this.#text.slice(0, SQUARE_LENGTH))
  }

  get subsquare(): GridSquare | null {
    return this.#text.length < SUBSQUARE_LENGTH
      ? null
      : new GridSquare(this.#text.slice(0, SUBSQUARE_LENGTH))
  }

  toString(): string {
    return this.#text
  }

  toJSON(): string {
    return this.#text
  }
}
