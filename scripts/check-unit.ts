import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const SOURCE_FOLDER = /^src\//
const TS_EXTENSION = /\.ts$/

/* vitest.config.ts covers the whole project with an HTML report; the check
   adds the terminal table and holds coverage to 100% */
const COVERAGE = [
  '--coverage',
  '--coverage.reporter=text',
  '--coverage.thresholds.100'
]

/* checks one unit, or the whole project with no argument: the specs must
   cover all of it, then kill every mutant; a unit counts only its own spec,
   which mirrors the source, so src/a/b.ts is checked by spec/a/b.spec.ts;
   both steps run even when coverage fails, so you see both reports; the
   project check also writes HTML reports to coverage/ and reports/ */
const source = process.argv[2]
const passed = source === undefined ? checkProject() : checkUnit(source)

if (passed.includes(false)) process.exit(1)

function checkProject(): boolean[] {
  return [
    run(
      ['vitest', 'run', ...COVERAGE, '--coverage.reporter=html'],
      process.env
    ),
    run(
      ['stryker', 'run', '--reporters', 'clear-text,progress,html'],
      process.env
    )
  ]
}

function checkUnit(source: string): boolean[] {
  if (!SOURCE_FOLDER.test(source) || !existsSync(source))
    fail('usage: npm run check [-- src/<path>/<unit>.ts]')

  const spec = specFor(source)
  if (!existsSync(spec)) fail(`no spec for ${source} at ${spec}`)

  const environment = { ...process.env, UNIT_SPEC: spec }

  return [
    run(
      ['vitest', 'run', ...COVERAGE, `--coverage.include=${source}`],
      environment
    ),
    run(['stryker', 'run', '--mutate', source], environment)
  ]
}

function specFor(source: string): string {
  return source
    .replace(SOURCE_FOLDER, 'spec/')
    .replace(TS_EXTENSION, '.spec.ts')
}

function run(command: string[], environment: NodeJS.ProcessEnv): boolean {
  const { status } = spawnSync('npx', command, {
    env: environment,
    stdio: 'inherit'
  })
  return status === 0
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}
