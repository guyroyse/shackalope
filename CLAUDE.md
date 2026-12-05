# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Shackalope** is an MCP server (HTTP, Streamable HTTP transport) that connects AI agents to amateur radio data and software, with MCP Apps views (interactive UI that hosts like Claude Desktop render in a sandboxed iframe).

## Commands

Six scripts, on purpose: keep it that way rather than adding helpers. The `dev:*` scripts are plumbing that `dev` runs, listed right under it.

- `npm run dev`: builds once, then runs three watchers via `concurrently`:
  - `dev:views`: `vite build --watch` (rebuilds the views)
  - `dev:server`: `node --watch dist/server.js` (the MCP server on `http://localhost:3000/mcp`, restarted when its bundle changes)
  - `dev:preview`: the Vite dev server, hosting the view preview at `http://localhost:5173/preview/`
- `npm run build`: type check, then `rimraf dist && vite build` (server bundle plus one page per view). A type error stops it before `dist/` is deleted.
- `npm start`: runs the built server. `PORT` overrides 3000.
- `npm test`: type check, then Vitest over every spec in `spec/`, writing an HTML coverage report to `coverage/index.html` (no coverage table in the terminal, and no thresholds). `npm test -- spec/<path>/<unit>.spec.ts` runs one unit's spec. A type error anywhere fails it.
- `npm run check -- src/<path>/<unit>.ts`: the unit check. It runs the unit's spec (`spec/<path>/<unit>.spec.ts`, mirroring `src/`) with coverage scoped to the unit, then mutation tests the unit with Stryker against that spec alone. Both thresholds are 100%, and it fails when either is missed. With no argument, `npm run check` does the same for the whole project: every spec, coverage over `src/`, and Stryker over everything `stryker.config.mjs` mutates. Both steps always run, so you see both reports, and the project check also writes HTML reports: `coverage/index.html` and `reports/mutation/mutation.html` (both git-ignored).
- `npm run format`: Prettier over the whole project.

The type check is two `tsc` passes, in both `build` and `test`: the root `tsconfig.json` covers server code, specs and scripts; `src/mcp/views/tsconfig.json` covers browser code (DOM types, no Node types). Vite and Vitest strip types without checking them, so nothing else catches a type error.

## Tests

Specs live in `spec/`, mirroring `src/`, named `<unit>.spec.ts`, and import what they test through the path aliases. `vitest.config.ts` merges `vite.config.ts` for those aliases. Its coverage settings are the project's (all of `src/` but the view apps, HTML only); the check adds the terminal table and the 100% thresholds. Its `UNIT_SPEC` environment variable narrows a run to one spec; `scripts/check-unit.ts` sets it so Stryker counts only the unit's own spec. Stryker is configured in `stryker.config.mjs`, which explains why it names a tsconfig that doesn't exist (TypeScript 7 has no JS API). Mark an accepted equivalent mutant with a `// Stryker disable next-line <mutator>: <reason>` comment.

## Architecture

The shape is ports and adapters (hexagonal), with three areas under `src/`: `core/` (the domain and the services), `inbound/` (the driving adapters: `http` and `mcp`) and `outbound/` (the driven adapters: `stores` for files, `sources` for remote data). `src/mcp/` is left holding only front-end code (the views' browser code, their shared helpers, the preview, and `uris.ts`). Calls go inbound → core → outbound through the core's ports, and dependencies point inward: the core imports nothing from either side, adapters import the core, and only the composition root sees everything. The path aliases (`@domain/*`, `@services/*`, `@inbound/*`, `@sources/*`, `@stores/*`, `@mcp/*`) name the folders, not the areas, so imports don't change when a folder moves. Ports are `interface`s in the service's own file. A **driven port** names what a service needs, with specific method names (e.g. `StationStorage`, with `loadStation`), and each outbound adapter and test fake `implements` it. A **driving port** names what a service offers the inbound side (e.g. `StationManagement`, with `get` and `update`), and the service `implements` it; `Services` (`core/services/services.ts`) is the set of driving ports, and each inbound adapter takes only the ports it uses (e.g. `registerStationQuery(server, station: StationManagement)`). Interfaces are for contracts something implements; `type` is for shapes of data (model types, JSON types). Ports are added one at a time, where a test needs a seam.

- **`src/server.ts`** and **`src/create-services.ts`**: the composition root. `server.ts` creates the `FolderVault`, then the services (`createServices`, which wires each service to its outbound adapters and the clock), then the HTTP app. The type of that set, `Services`, lives in the core (`core/services/services.ts`), so the inbound side depends on the core, not on the root.
- **`src/inbound/http/`**: a Hono app. `/mcp` is handled by `createMcpHandler` from the v2 MCP SDK, which is stateless (a fresh `McpServer` per request), so the server can't push notifications. Every route rejects non-localhost `Host` headers, and `/mcp` rejects foreign `Origin` headers.
- **`src/inbound/mcp/`**: the MCP surface. `mcp-server.ts` registers every adapter, organized by how things are used, not by MCP primitive:
  - `queries/`: read-only. Each is a **resource** (the canonical data), plus a tool only where the model needs reliable access. Hosts handle resources unevenly (Claude Desktop doesn't let the model read them), so anything the model must know comes back from a tool. Read tools return a `resource_link` to their resource.
  - `actions/`: tools with side effects.
  - `views/<name>/show-<name>.ts`: registers the show tool and its `ui://` resource (through `views/view-resource.ts`). The view's browser code is in `src/mcp/views/<name>/app/` (`index.html`, `main.ts`, `render.ts`, `styles.css`). Show tools return their data as text and `structuredContent` too, so the model can discuss what the user sees.
  - Alongside them: the text the model reads (`describeStation`, `describeCard`, the `summarize…` functions, which views import too), the zod output schemas (`*-schema.ts`), and `paragraph`, a template tag that lets descriptions wrap in source but reach hosts as one line. Every tool declares a strict input schema (unknown arguments are an error) and an output schema for its `structuredContent`. Each adapter's spec drives it over a real `McpServer` and `Client` joined by `InMemoryTransport`, with fakes of its ports.
- **`src/mcp/`**: front-end code only.
  - `views/shared/`: `theme.css` (the tokens: a green-phosphor terminal in dark, its printout in light), `base.css`, `components.css` (panel, labels, buttons, readouts, signal-bar ratings, activity ramp), `fonts.css` (Doto, Chakra Petch and Azeret Mono, bundled and inlined as woff2, since a view can't load fonts from a URL), browser helpers shared by views (`readouts.ts`, `ratings.ts`, `guards.ts`), and `view-app.ts` (creates and connects the ext-apps `App`, follows the host's theme).
  - `uris.ts`: every URI the server serves. It's browser-safe, so views import URIs from here, never from server modules (which would bundle server code into the view).
- **`src/core/domain/`**: the domain model: value objects (e.g. `Callsign`, `GridSquare`, `Frequency`) and `Station`. Classes with a private constructor and static factories (`parse()`, `of()`, `fromJSON()`) that validate and normalize, and a `toJSON()` that gives plain data. Services and stores use them; what crosses to views and the vault stays plain data, so views import only the JSON types (e.g. `StationJSON`), type-only.
- **`src/core/services/<domain>/`**: domain logic. `model.ts` holds types only (views import them), while I/O and logic live in separate files. Services cache in memory and take the clock as an injected `now: () => number` (the composition root passes `Date.now`); remote data comes through a source adapter, e.g. `BandConditionsService` caches what `HamQSL_Source` fetches. Band activity is the one live feed: `BandActivityService` opens an MQTT connection to PSKReporter on the first request, keeps a 15-minute window of receptions in memory, and closes after 10 minutes with no requests. Since the server can't push, its view polls the resource every 10 seconds, and that polling also keeps the feed open.
- **`src/outbound/sources/`**: adapters for remote data, the network counterpart of stores: each fetches and translates one external feed into the service's model types, with no caching (e.g. `HamQSL_Source`). They depend inward on the domain and on the model types their port uses.
- **`src/outbound/stores/`**: file I/O on the **vault**, a folder of plain, user-owned files in open formats (JSON now, ADIF planned for the logbook). `FolderVault` is the file helper the stores share: it does safe writes (temp file, then rename) and refuses paths that escape its root. Each store is a small adapter built on it, named for what it holds and how (e.g. `StationFileStore`).
- **The vault's location** is the OS's per-user app data folder plus a layout version: `~/.local/share/shackalope/v1` on Linux, with `Shackalope` folders on macOS and Windows. A future layout gets `v2/` and migrates from `v1/`.

### How a view works

Hosts fetch a view's HTML over MCP (`resources/read` on its `ui://` URI) and put it into a sandboxed iframe, so it can't load anything from a URL. Each view must therefore be one self-contained file. `vite.config.ts` builds the server plus one Vite "environment" per view folder that has `app/index.html`, using `vite-plugin-singlefile` to inline the JS and CSS. Output goes to `dist/views/<name>/app/index.html`, which `views/view-resource.ts` reads from disk on each request. Views read images and data through `app.readServerResource()` and call tools through `app.callServerTool()`, both relayed by the host. After a view changes what the user sees, it should tell the model via `app.updateModelContext()`.

### The preview

`src/mcp/views/preview/` is a development-only host page, built on ext-apps' `AppBridge` and the MCP `Client`. It calls the real show tool on the running server (proxied at `/mcp` by the Vite dev server) and renders the view from source, so CSS edits update instantly. A new view needs an entry in `preview/scenarios.ts` (its show tool and sample arguments).

## Conventions

- **Commits:** a single brief line, with no Claude attribution or trailers. The `attribution` setting in `.claude/settings.json` turns off the automatic trailers.
- **Imports:** path aliases `@domain/*`, `@inbound/*`, `@mcp/*`, `@services/*`, `@sources/*` and `@stores/*` for any import that goes up a folder; same-folder and child imports stay relative. No `.js` extensions (`moduleResolution: "bundler"`). The one exception: `vitest.config.ts` imports `./vite.config.ts` with its extension, because Vite's native config loader (planned as its default) needs it. CSS `@import`s stay relative.
- **TypeScript style** follows Guy's personal style (the `code-typescript-like-guy` skill), enforced for formatting by `.prettierrc`. A Claude Code `PostToolUse` hook (`.claude/hooks/format.ts`) runs Prettier on every file Claude writes or edits; Prettier never rewraps comments or strings, so keep those within 80 columns by hand.
- **Files** are named for what they hold: one file per tool (`get-…`, `set-…`, `show-…`), resources named for their URI scheme.

## Gotchas

- Claude Desktop fetches the tool list when it connects, and this server never announces changes, so after adding, renaming or re-describing a tool, Desktop must be fully restarted. Views showing up as plain text usually means Desktop has a stale tool list, or the model called a `get_` tool, which has no view.
- Desktop can only show views that have been built, so `dist/` must exist (`npm run dev` or `npm run build`).
- `npm run build` starts by deleting `dist/`, which takes down the server a running `npm run dev` is watching; while dev is running, let its watchers rebuild instead.
- A view reports its own height to the host; content that appears after its last report (e.g. a caption that renders when an image loads) may be clipped.
