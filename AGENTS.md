# AgnoOrc — Project Knowledge Base

## What this project is
AgnoOrc is a VS Code extension (v0.1.0, publisher DomusDejanas): a visual UI to define
AI agents and sub-agents **once** in an internal format, then export them to multiple
agent harnesses ("agnostic orchestrator").

## Tech stack & constraints
- Plain JavaScript (CommonJS), no TypeScript, no build step, no bundler.
- **No runtime npm dependencies**: the only import is the `vscode` module provided by
  the Extension Host. Keep tests dependency-free (`node:test`).
- Targets VS Code `^1.85.0` (see `engines.vscode` in `package.json`).

## Project layout
- `src/extension.js` — entry point: `activate`/`deactivate`, registers the webview
  provider and the commands `agnoorc.newAgent`, `agnoorc.addPreset`, `agnoorc.export`,
  `agnoorc.openDefinitions`.
- `src/core/agentStore.js` — loads/saves `.agnoorc/agents.json` in the workspace.
- `src/core/schema.js` — validation of the internal agent format.
- `src/core/compatibility.js` — per-field / per-harness compatibility badges.
- `src/core/presets.js` — orchestration presets (see below); pure module, no `vscode`
  import, so it is unit-testable with plain `node --test`.
- `src/core/exporters/` — one exporter per harness, plus `index.js` orchestrating export.
- `src/ui/provider.js`, `src/ui/html.js` — webview panel (Activity Bar container
  `agnoorc-container`, view `agnoorc.main`).
- `test/` — unit tests using `node:test`.
- `media/agnoorc.svg` — Activity Bar icon.

## Orchestration presets
`src/core/presets.js` holds ready-made agent teams (supervisor + specialists,
sequential pipeline, implement + review pair) that the user adds in one click from
the webview ("Orchestration presets" section) or the `agnoorc.addPreset` command.
Key facts for future changes:
- Inside a preset, agents reference each other by a preset-local `key`; sub-agent
  lists contain keys. `instantiatePreset(preset, existingAgents, generateId?)`
  remaps keys to fresh ids (two passes, so forward references work) and deduplicates
  names against existing agents (`reviewer` → `reviewer-2`, kebab-case safe).
- Preset graphs must be **acyclic** — `validateAgent` rejects cycles, so "review
  loop" presets are one-directional (implementer → reviewer), never mutual.
- `validatePreset(preset)` checks a preset definition itself (unique keys,
  resolvable refs, acyclic graph) by reusing `validateAgent` with synthetic ids.
- The webview sends its in-memory agents with `instantiatePreset` messages so
  unsaved form edits survive; the command-palette path delegates to the webview
  when the panel is alive, else loads from the store (`provider.requestAddPreset`).
- The default id generator is module-level (shared counter) so repeated
  instantiations within the same millisecond cannot collide.

## Harness export targets
| Harness | Format | Path |
|---|---|---|
| Copilot | Markdown + frontmatter | `.github/agents/*.agent.md` |
| Claude Code | Markdown + frontmatter | `.claude/agents/*.md` |
| Codex | TOML | `.codex/agents/*.toml` |

The internal format (`.agnoorc/agents.json`) is the **single source of truth** and is
meant to be committed to git so the whole team shares the same agent definitions.
Exporters only translate it — never edit generated harness files as the primary source.

## Common commands
- `npm test` — run unit tests (`node --test`, no install needed).
- `node --check <file>` — syntax check (also used in CI).
- `F5` in VS Code — launch the Extension Development Host to try the extension
  (config in `.vscode/launch.json`).
- `npm run package` — build the `.vsix` via `npx @vscode/vsce package`.

## Git & CI
- The only branch is **`master`** (default on GitHub). The old empty `main` branch was
  deleted — do not recreate it.
- CI (`.github/workflows/ci.yml`) runs syntax checks and tests on every push/PR — keep
  them green.

## Branch naming
- Format: `<author>/<type>/<short-description>` (lowercase, kebab-case description).
  - `author`: who does the work — `vibe` for the AI agent, otherwise a username.
  - `type`: `feature` for new functionality, `bugfix` for fixes to existing behavior.
  - `short-description`: what is being done, e.g. `added-ui`, `fixed-validations`.
- Examples: `vibe/feature/added-ui`, `vibe/bugfix/fixed-validations`.
- `master` is the only long-lived branch; every other branch follows this convention.

## Knowledge base maintenance
- This file is the project's shared knowledge base: **keep it current**. After
  completing a task, update it whenever something important was learned or changed
  (architecture decisions, conventions, commands, gotchas, layout changes), and fix
  or remove anything that has become outdated.
- Skip trivial changes; record only what is worth remembering in future sessions.
  When in doubt, add a concise note rather than staying silent.

## Conventions
- CommonJS (`require` / `module.exports`), `'use strict'` at the top of files.
- No dependencies unless strictly necessary; if one is added, update this file.
