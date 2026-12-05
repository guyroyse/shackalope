const WHITESPACE = /\s+/g

/* String.raw reads whatever it's given as raw, so handing it the cooked
   strings keeps their escapes interpreted. String() takes symbols too. */
export function paragraph(
  strings: TemplateStringsArray,
  ...values: unknown[]
): string {
  const text = String.raw({ raw: strings }, ...values.map(String))
  return text.replace(WHITESPACE, ' ').trim()
}
