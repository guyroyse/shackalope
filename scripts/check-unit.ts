import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const SOURCE_FOLDER = /^src\//
const TS_EXTENSION = /\.ts$/

/* checks one unit: its spec must cover all of it, then kill every mutant;
   the spec mirrors the source, so src/a/b.ts is checked by spec/a/b.spec.ts */
const source = process.argv[2]
if (!source || !SOURCE_FOLDER.test(source) || !existsSync(source))
  fail('usage: npm run check -- src/<path>/<unit>.ts')

const spec = specFor(source)
if (!existsSync(spec)) fail(`no spec for ${source} at ${spec}`)

const environment = { ...process.env, UNIT_SPEC: spec }

run(['vitest', 'run', '--coverage', `--coverage.include=${source}`])
run(['stryker', 'run', '--mutate', source])

function specFor(source: string): string {
  return source
    .replace(SOURCE_FOLDER, 'spec/')
    .replace(TS_EXTENSION, '.spec.ts')
}

function run(command: string[]) {
  const { status } = spawnSync('npx', command, {
    env: environment,
    stdio: 'inherit'
  })
  if (status !== 0) process.exit(status ?? 1)
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}
