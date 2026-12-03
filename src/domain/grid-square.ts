const GRID_SQUARE = /^([A-Ra-r]{2})([0-9]{2})([A-Xa-x]{2})?$/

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

    const [, field, square, subsquare = ''] = match
    return new GridSquare(
      `${field.toUpperCase()}${square}${subsquare.toLowerCase()}`
    )
  }

  toString(): string {
    return this.#text
  }

  toJSON(): string {
    return this.#text
  }
}
