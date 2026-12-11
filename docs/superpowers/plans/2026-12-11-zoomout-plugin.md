# Zoomout Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The AI coding assistant plugin `zoomout`: hooks that record each AI turn (prompt, edited files, end) for the VS Code extension, and the `/zoomout:map` and regroup skills that let the AI build and maintain the committed `.codemap/` safely, with user edits guarded.

**Architecture:** New workspace `packages/plugin`. A small CLI (`src/cli.ts`) wraps `@zoomout/core` and is bundled with esbuild into one committed file, `packages/plugin/bin/zoomout.mjs`, plus the five tree-sitter `.wasm` files, so the installed plugin needs only Node — no `npm install`. Hooks run a separate dependency-free script, `bin/hook.mjs`, that only appends JSON lines. The AI never edits box files directly: it edits one proposal file, and `apply` validates it, runs the guard and saves. Plan 3 (the VS Code extension) reads the same event file and box files.

**Tech Stack:** Node 20+, TypeScript (strict), vitest, esbuild (bundling), `@zoomout/core` (workspace).

**Spec:** `docs/superpowers/specs/2026-12-10-zoomout-design.md` (§4 constraints, §6.1 pieces, §6.2 user edits, §6.5 descriptions, §6.6 first build). Core API: `packages/core/src/index.ts`.

## Naming rule (binding, from the repo owner)

The vendor's or product's name must not appear anywhere in tracked files or commit messages. Two host-required technical names are the only exceptions, and they appear **only** where the host needs them:
- `<MANIFEST_DIR>` — the host's required plugin-manifest folder name. It holds `plugin.json` (plugin) and `marketplace.json` (repo root). Exact spelling is given to implementers in the task dispatch, never written in docs or code comments.
- `<ROOT_VAR>` — the host's plugin-root variable, as `${...}`, used only inside `packages/plugin/hooks/hooks.json` and `packages/plugin/skills/*/SKILL.md` to locate `bin/`. Exact spelling is given in the dispatch.
Everywhere else say "the AI", "the assistant" or "the host". Scripts read the project folder from hook input `cwd`, never from a host environment variable. No `Co-Authored-By` or "Generated with" lines in commits or PRs.

## Global Constraints

- Node ≥ 20 is the only runtime requirement for the installed plugin. `bin/` is self-contained: `bin/zoomout.mjs`, `bin/hook.mjs`, `bin/wasm/*.wasm`.
- All paths in events, proposals and CLI output are **repo-relative POSIX**. The primary dev machine is Windows: hook input `file_path` arrives absolute with backslashes.
- Repo root resolution (`findRoot(start)`): nearest ancestor (inclusive) containing a `.codemap/` directory; else `git rev-parse --show-toplevel` run in `start`; else `start`.
- Local, uncommitted files live in `.codemap/.local/` (already ignored by `.codemap/.gitignore`, written by `init`): `events.jsonl`, `state.json`, `snapshot.json`, `proposal.json`, `fingerprints.json`.
- Committed team settings: `.codemap/settings.json` = `{ "refreshDescriptionsAfterTurn": false }`.
- Hooks: never throw, always exit 0, finish in well under 1 s, write **nothing** to stdout except the optional Stop block JSON, and do nothing at all when no `.codemap/` exists at or above `cwd`.
- Events are one JSON object per line, `v: 1`. Prompt text capped at `MAX_PROMPT_CHARS = 2000`, end message at `MAX_MESSAGE_CHARS = 4000`. Before appending, if `events.jsonl` exceeds 5,000,000 bytes, rename it to `events.1.jsonl` (replacing any old one).
- The plugin never calls the AI itself and never uses the network.
- `apply` saves nothing when the proposal has errors. User-set fields (`setBy: 'user'`) survive every `apply` that is not `--by-user`.
- Limits come from core `limits.ts`: `MAX_CHILD_BOXES = 7`, `MAX_LEAF_FILES = 25`.

## Review Focus

1. **Windows hook paths** (`C:\repo\src\a.ts`, drive-letter case differing from `cwd`, paths outside the repo): edit events get `src/a.ts`; outside paths are skipped. → Task 6 tests.
2. **Hooks in the wrong place** (no `.codemap/`, `cwd` in a subfolder, not a git repo, malformed or empty stdin): silent no-op or walk up to the root; never an error shown to the user. → Task 6 tests.
3. **Two sessions in one repo at once:** each session's edits carry that session's turn; turn numbers never repeat; lines never interleave. → Task 6 tests.
4. **A bad proposal** (invalid JSON, duplicate or unsafe ids, >7 child boxes, a glob that matches nothing, a parent cycle): `apply` prints every problem, exits 1, and leaves `.codemap/boxes/` byte-identical. → Task 4 tests.
5. **A refresh that tramples user edits** (AI renames a user-named box, moves a user-assigned file): `apply` restores them and prints what it restored. → Task 4 tests.

---

## File Structure

```
.gitattributes                         # bin/wasm/*.wasm binary; bin/zoomout.mjs linguist-generated -diff
<MANIFEST_DIR>/marketplace.json        # repo-root marketplace listing the plugin at ./packages/plugin
README.md                              # install + use
packages/core/src/
  parse/loader.ts      # + setWasmDir
  events.ts            # ZoomoutEvent, parseEvents, constants
  proposal.ts          # parseBox use, validateProposal
  fingerprint.ts       # boxFingerprints, outdatedBoxes
  map/store.ts         # + export parseBox
packages/plugin/
  package.json          # "@zoomout/plugin", private; devDeps esbuild 0.28.2, vitest, typescript; dep "@zoomout/core": "0.0.1"
  tsconfig.json  vitest.config.ts
  <MANIFEST_DIR>/plugin.json
  hooks/hooks.json
  skills/map/SKILL.md
  skills/regroup/SKILL.md
  src/root.ts          # findRoot
  src/cli.ts           # init | summary | export | apply | status | owners
  scripts/bundle.mjs   # esbuild -> bin/zoomout.mjs, copy wasm
  bin/zoomout.mjs      # GENERATED, committed
  bin/wasm/*.wasm      # copied, committed
  bin/hook.mjs         # hand-written, no dependencies
  test/*.test.ts
```

## New core interfaces (Tasks 1–3)

```ts
// parse/loader.ts — must be called before the first getParser(); later calls throw.
export function setWasmDir(dir: string): void;   // tree-sitter.wasm and grammar files are loaded from `dir`

// events.ts
export const EVENTS_FILE = '.codemap/.local/events.jsonl';
export const MAX_PROMPT_CHARS = 2000;
export const MAX_MESSAGE_CHARS = 4000;
export type ZoomoutEvent =
  | { v: 1; type: 'turn-start'; session: string; turn: number; at: string; prompt: string }
  | { v: 1; type: 'edit'; session: string; turn: number; at: string; tool: string; path: string }
  | { v: 1; type: 'bash'; session: string; turn: number; at: string; durationMs?: number }
  | { v: 1; type: 'turn-end'; session: string; turn: number; at: string; message: string };
export function parseEvents(text: string): { events: ZoomoutEvent[]; bad: number };  // skips blank lines; bad = unparsable or wrong-shape lines

// map/store.ts
export function parseBox(raw: unknown): { box: Box } | { error: string };  // same checks loadMap applies to one file

// proposal.ts
export interface ProposalIssue { level: 'error' | 'warning'; boxId?: string; message: string; }
export interface Coverage { sourceFiles: number; assigned: number; unsorted: number; }
export function parseProposal(raw: unknown): { map: CodeMap; issues: ProposalIssue[] };   // raw = { boxes: Box[] }
export function validateProposal(map: CodeMap, index: StructureIndex): { issues: ProposalIssue[]; coverage: Coverage };

// fingerprint.ts
export type Fingerprints = Record<string, Record<string, string>>;   // boxId -> repo path -> contentHash, over the box's whole subtree incl. unsorted files of an area
export function boxFingerprints(map: CodeMap, index: StructureIndex, assignment: FileAssignment): Fingerprints;
export function outdatedBoxes(before: Fingerprints, now: Fingerprints): string[];   // sorted ids
```

All new core exports are re-exported from `packages/core/src/index.ts`.

---

### Task 1: Core — wasm dir override and the event format

**Files:**
- Modify: `packages/core/src/parse/loader.ts`, `packages/core/src/index.ts`
- Create: `packages/core/src/events.ts`
- Test: `packages/core/test/loader.test.ts`, `packages/core/test/events.test.ts`

- [ ] **Step 1: Write the failing tests**
  - `setWasmDir` test: copy `tree-sitter.wasm` (from `web-tree-sitter`) and the four grammar files (from `tree-sitter-wasms/out`) into a temp dir; in a fresh module instance (`vi.resetModules()` + dynamic import) call `setWasmDir(tmp)`, then `getParser('py')` parses `def f():\n  pass\n` without error. A second module instance where `setWasmDir` is called after `getParser` → throws.
  - `parseEvents`: four valid lines (one of each type) + a blank line + `not json` + `{"v":2,"type":"edit"}` → 4 events, `bad: 2`. Each returned event deep-equals its input line.
- [ ] **Step 2: Run** `npm test -w @zoomout/core -- loader events` → FAIL (`setWasmDir` / module missing).
- [ ] **Step 3: Implement.** Loader: when a wasm dir is set, call `Parser.init({ locateFile: (name: string) => join(dir, name) })` and load grammars from `join(dir, GRAMMAR_FILES[lang])`; otherwise keep today's `require.resolve` path. `parseEvents` validates `v === 1`, a known `type`, and the field types listed above.
- [ ] **Step 4: Run** the two tests → PASS; full core suite and `tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `feat(core): wasm directory override and turn event format`

### Task 2: Core — proposal validation

**Files:**
- Modify: `packages/core/src/map/store.ts` (export `parseBox` built from the existing per-file checks; `loadMap` keeps using it), `packages/core/src/index.ts`
- Create: `packages/core/src/proposal.ts`
- Test: `packages/core/test/proposal.test.ts` (uses the `mini-app` fixture index)

Rules in `validateProposal` (errors unless marked warning):
- `parseProposal`: input must be `{ boxes: [...] }`; each entry through `parseBox`; duplicate ids → error; ids must match `/^[a-z0-9][a-z0-9-]*$/`.
- Exactly one box with id `app`; root invariants as in `loadMap`; every parent exists; no parent cycles; `area` boxes have parent `app`; `module` boxes have an `area` or `module` parent.
- More than `MAX_CHILD_BOXES` child boxes under any box → error naming the box and its count.
- An `ai`-set file pattern that matches no non-test source file in the index → error naming the pattern. (A `user`-set one → warning.)
- `name.value` empty or longer than 40 chars → error. `description.value` longer than 160 chars or containing a newline → error.
- `inferredEdges[].to` must be an existing box other than itself → error. `label` longer than 30 chars → error.
- A leaf module (no child boxes) with more than `MAX_LEAF_FILES` assigned files → **warning** "needs regrouping".
- `coverage` from `assignFiles`: `sourceFiles` = non-test files in the index, `assigned` = files in `byFile`, `unsorted` = the rest. `assigned / sourceFiles < 0.9` → **warning** listing up to 10 unsorted directories with counts.
- Issues sorted: errors first, then by `boxId`, then message.

- [ ] **Step 1: Write failing tests** — a valid 5-box proposal for the fixture (`app`; areas `frontend` `frontend/**`, `backend` `backend/**`; modules `api` `backend/routers/**`, `data` `backend/services/**` + `backend/core/db.py`) → no errors, `coverage.assigned === coverage.sourceFiles`. One test per error rule above, each asserting the exact `boxId` and that `level === 'error'`. One test each for the two warnings.
- [ ] **Step 2: Run** `npm test -w @zoomout/core -- proposal` → FAIL.
- [ ] **Step 3: Implement** `parseBox`, `parseProposal`, `validateProposal`.
- [ ] **Step 4: Run** → PASS; full suite + tsc → PASS.
- [ ] **Step 5: Commit** `feat(core): proposal parsing and validation`

### Task 3: Core — description fingerprints

**Files:** Create `packages/core/src/fingerprint.ts`; modify `index.ts`; test `packages/core/test/fingerprint.test.ts`.

`outdatedBoxes` rule (spec §6.5 leaves "significant" to the builder): a box present in **both** inputs is outdated when `(added + removed + changed) / max(1, before file count) >= 0.3`, or it had 0 files before and has ≥ 1 now. Boxes missing from `before` are never outdated (no baseline).

- [ ] **Step 1: Failing tests** — fingerprints of the fixture map above: `backend` includes every non-test backend file, `api` only `backend/routers/**`. Change 1 of 4 api files' hash → `api` not outdated (25%); change 2 → outdated. Add a file to an empty box → outdated. A box absent from `before` → not listed. Output sorted.
- [ ] **Step 2: Run** `npm test -w @zoomout/core -- fingerprint` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; full suite + tsc → PASS.
- [ ] **Step 5: Commit** `feat(core): box fingerprints and outdated descriptions`

### Task 4: Plugin package and CLI

**Files:**
- Modify: root `package.json` (nothing if `packages/*` already covers it), `.gitignore` (nothing new)
- Create: `packages/plugin/package.json`, `tsconfig.json`, `vitest.config.ts`, `src/root.ts`, `src/cli.ts`
- Test: `packages/plugin/test/cli.test.ts` (runs `src/cli.ts` through its exported `run(argv, cwd): Promise<{ code: number; out: string; err: string }>`; every test copies the core `mini-app` fixture into a temp dir and `git init`s it)

CLI: `zoomout <command> [args]`, run from anywhere inside the repo; root via `findRoot(cwd)`.

| Command | Behaviour |
|---|---|
| `init` | Root = git top-level (else cwd). Creates `.codemap/boxes/`, `.codemap/.gitignore` containing `.local/\n`, and `.codemap/settings.json` (Global Constraints) if missing. Idempotent. Prints the root. |
| `summary` | Prints `summarize(buildIndex(root))`. If a map exists, appends `## Current map` with one line per box: `<id> (<kind>, parent <parent>) "<name>" [name:<setBy>] — <n> files`. |
| `export` | Writes `snapshot.json` (the current `loadMap` result, `{ boxes }`) and `proposal.json` (`{ boxes: Box[] }`, same boxes sorted by id, 2-space JSON). With no map yet, both have `boxes: []`. Prints the proposal path. |
| `apply [--by-user]` | Reads `proposal.json` → `parseProposal` → `validateProposal` against a fresh index. Any error → print all issues, exit 1, write nothing. Else, unless `--by-user`: `guardUserFields(snapshot ?? current map, proposed)`; re-validate the guarded map and print any resulting errors as warnings (user edits win). Save every box (`saveBox`), delete box files not in the result (`deleteBox`), write `fingerprints.json` from the result, delete `proposal.json` and `snapshot.json`. Print: `Saved <n> boxes (<a> areas, <m> modules). Coverage: <assigned> of <sourceFiles> source files (<unsorted> unsorted).`, then one line per restored item (`restored: …`), then warnings. Exit 0. |
| `status [--json]` | Map problems; boxes needing regrouping (from `buildView` flags over all boxes); unsorted files per area (count + first 5 paths); outdated boxes (`outdatedBoxes(fingerprints.json, now)`; none if the file is missing); coverage. Text by default, one JSON object with those five keys under `--json`. |
| `owners [--json] <path>...` | For each repo path, the box id it is assigned to (or `null`), using `assignFiles` over an index built only from those paths (no parsing). JSON object path → id. |

Unknown command or missing proposal → usage/error message on stderr, exit 1. No stack traces.

- [ ] **Step 1: Failing tests** — `init` twice → same tree, exit 0. `export` with no map → empty proposal. Write the Task 2 valid proposal, `apply` → 5 box files, exit 0, coverage line correct, proposal/snapshot gone. **Review Focus 4:** an invalid proposal (one case per: bad JSON, duplicate id, 8 child areas, dead glob, cycle) → exit 1 and `.codemap/boxes/` byte-identical (compare a hash of every file before/after). **Review Focus 5:** save a map whose `api` box has `name` set by `user` and assignment `backend/routers/items.py` set by `user`; `export`; edit the proposal to rename `api` and move that file to `data`; `apply` → both restored, output contains `restored:` lines; with `--by-user` the same edit is kept. `status --json` after an edit to 2 of the fixture's 3 router files' content → `api` listed as outdated. `owners --json backend/routers/items.py nope.ts` → `{ "backend/routers/items.py": "api", "nope.ts": null }`. `findRoot` from `backend/routers` → temp root.
- [ ] **Step 2: Run** `npm test -w @zoomout/plugin` → FAIL.
- [ ] **Step 3: Implement** `root.ts` and `cli.ts`.
- [ ] **Step 4: Run** → PASS; `tsc --noEmit -p packages/plugin` → PASS.
- [ ] **Step 5: Commit** `feat(plugin): map CLI (init, summary, export, apply, status, owners)`

### Task 5: Bundle

**Files:** Create `packages/plugin/scripts/bundle.mjs`, `packages/plugin/src/main.ts` (entry: `setWasmDir(join(dirname(fileURLToPath(import.meta.url)), 'wasm'))`, then `run(process.argv.slice(2), process.cwd())`, set `process.exitCode`), `bin/zoomout.mjs`, `bin/wasm/` (5 files), `.gitattributes`; test `packages/plugin/test/bundle.test.ts`. Add `"bundle": "node scripts/bundle.mjs"` to the plugin's scripts.

esbuild options: entry `src/main.ts`, `bundle: true`, `platform: 'node'`, `format: 'esm'`, `target: 'node20'`, `minify: false`, `legalComments: 'none'`, banner = `#!/usr/bin/env node` + a `createRequire(import.meta.url)` shim so bundled CommonJS dependencies work. Copy `tree-sitter.wasm` and the four grammar files into `bin/wasm/`.

- [ ] **Step 1: Failing tests** — (a) **freshness:** bundling into a temp dir produces bytes identical to the committed `bin/zoomout.mjs`; (b) `node bin/zoomout.mjs summary` in a temp copy of the fixture (cwd = that copy, no `node_modules` reachable from it) exits 0 and prints `GET /api/items/{item_id} -> backend/routers/items.py`; (c) `bin/zoomout.mjs` contains no vendor or product name (build the search strings by concatenation so this test file itself stays clean).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**, run `npm run bundle -w @zoomout/plugin`, commit the outputs.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `build(plugin): self-contained bundle with grammars`

### Task 6: Hook script

**Files:** Create `packages/plugin/bin/hook.mjs` (plain ESM JavaScript, Node built-ins only); test `packages/plugin/test/hook.test.ts` (spawns `node bin/hook.mjs <mode>` with JSON on stdin).

Modes (`process.argv[2]`), reading the hook input JSON from stdin. Fields used: `session_id`, `cwd`, `prompt`, `tool_name`, `tool_input.file_path` (or `tool_input.notebook_path`), `duration_ms`, `stop_hook_active`, `last_assistant_message`. Root = `findRoot`-equivalent walk up from `cwd` for `.codemap/` **only** (no git call; no `.codemap/` → exit 0 silently).

- `prompt`: in `state.json` (`{ "turn": number, "sessions": { [sessionId]: number } }`, written via temp file + rename) increment `turn`, set `sessions[session_id] = turn`; append `turn-start` with `prompt` truncated to `MAX_PROMPT_CHARS`.
- `tool`: turn = `sessions[session_id]` (absent → 0). `tool_name === 'Bash'` → append `bash` with `durationMs` when present. Otherwise take the file path; make it repo-relative POSIX (`path.resolve` + `path.relative`, comparing case-insensitively on win32); skip it if outside the root or under `.codemap/`; append `edit` with `tool: tool_name`.
- `stop`: append `turn-end` with the message truncated to `MAX_MESSAGE_CHARS`. Then, only if `.codemap/settings.json` has `refreshDescriptionsAfterTurn: true` **and** `stop_hook_active` is not true **and** this session's turn has ≥ 1 `edit` event: run `node <dir of hook.mjs>/zoomout.mjs owners --json <paths>`, collect the distinct non-null box ids, and if any, print exactly one JSON object `{ "decision": "block", "reason": "Zoomout: update the one-line descriptions of these map boxes to match the code you just changed: <ids>. Use the zoomout map skill's refresh steps, change only AI-set descriptions, then stop." }`.
- Every append: one `fs.appendFileSync` of one line ending in `\n`; rotate first per Global Constraints. Any exception anywhere → exit 0 with no output.

- [ ] **Step 1: Failing tests** — prompt → tool(Write) → tool(Edit) → tool(Bash) → stop produces 5 well-formed lines that `parseEvents` accepts, all with turn 1. **Review Focus 1:** an absolute path built with `path.join(root, 'src', 'a.ts')` → `src/a.ts`; on win32 additionally a backslash path with the drive letter upper-/lower-cased differently from `cwd`; a path outside the root and one under `.codemap/` → no line. **Review Focus 2:** no `.codemap/` → no file created, exit 0, empty stdout; `cwd` = a subfolder → events written at the root; stdin `not json` and empty stdin → exit 0, empty stdout. **Review Focus 3:** prompts from sessions `A` then `B`, then an edit from `A` → the edit has A's turn (1), B's turn is 2. A 3,000-char prompt is stored as 2,000 chars. Rotation at > 5,000,000 bytes. Stop with the setting off → no stdout; on, with edits and `stop_hook_active: false` → the block JSON naming the box (needs a saved map in the temp repo); with `stop_hook_active: true` → no stdout.
- [ ] **Step 2: Run** `npm test -w @zoomout/plugin -- hook` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(plugin): turn-recording hook script`

### Task 7: Plugin manifest, hooks, skills, marketplace and naming guard

**Files:** Create `packages/plugin/<MANIFEST_DIR>/plugin.json`, `packages/plugin/hooks/hooks.json`, `packages/plugin/skills/map/SKILL.md`, `packages/plugin/skills/regroup/SKILL.md`, `<MANIFEST_DIR>/marketplace.json` (repo root), `README.md`; test `packages/plugin/test/plugin-files.test.ts`, `packages/plugin/test/naming.test.ts`. Modify the spec: in §4, remove the two documentation URLs that now point at a non-existent host (keep the sentences, ending them with "(see the host's hooks / plugin docs)").

Before writing the manifests, read the host's current plugin, marketplace, hooks and skills documentation and match field names exactly; note in the task report anything that differs from below.

- `plugin.json`: `name: "zoomout"`, `version: "0.1.0"`, `description: "A live, layered map of your codebase that shows what each AI turn changed."`, `author: { "name": "Hariom Nagar" }`, `repository: "https://github.com/Hariom-Nagar211/Zoomout"`.
- `hooks.json`: `UserPromptSubmit` → `node "<ROOT_VAR>/bin/hook.mjs" prompt`; `PostToolUse` with matcher `Write|Edit|MultiEdit|NotebookEdit|Bash` → `… tool`; `Stop` → `… stop`. `type: "command"`, `timeout` 10 (30 for Stop). Top-level `description`.
- `marketplace.json`: marketplace name `zoomout`, owner `Hariom-Nagar211`, one plugin `zoomout` with source `./packages/plugin`.
- `skills/map/SKILL.md` — frontmatter `name: map`, `description` (build or refresh the Zoomout map in `.codemap/`; use for `/zoomout:map` or when asked to build/refresh the map), `argument-hint: "[refresh]"`. Every command is written `node "<ROOT_VAR>/bin/zoomout.mjs" <cmd>`. Body must state, in this order:
  1. **First build:** `init` → `export` → `summary` → read at most ~15 key files (entry points, route files, configs, READMEs) → write `.codemap/.local/proposal.json` → `apply`; on errors fix the proposal and re-run `apply` until it succeeds; then tell the user the box count, coverage and how to open the map.
  2. **Grouping rules:** one `app` box; 3–7 areas; nest modules so no box has more than 7 child boxes; a leaf module holds at most ~25 files; prefer directory globs (`dir/**`), exact paths only for stragglers; never assign test files; put database migrations in one module named "Database migrations"; ids lowercase-kebab and stable across refreshes; names ≤ 3 words in Title Case; descriptions one plain sentence (≤ 120 chars) saying what the part does for the product; `setBy: "ai"` on everything the AI writes; `inferredEdges` only for connections parsing cannot see (database, queue, cache, external API), labels ≤ 3 words.
  3. **Refresh** (argument `refresh`): `status` → `export` → in the proposal: rewrite AI-set descriptions of the boxes `status` lists as outdated, place unsorted files (extend an existing box's patterns or add a module), split boxes that need regrouping into sub-modules → `apply`.
  4. **Never** change a field whose `setBy` is `"user"`, never move a file out of a box where it is assigned by `"user"`, never rename a user-named box, never edit files in `.codemap/boxes/` directly — only through `proposal.json` + `apply`.
- `skills/regroup/SKILL.md` — `name: regroup`, `description`: use when the user asks to rename, move, merge or split parts of the Zoomout map. Steps: `export` → make exactly the change the user asked for → set `setBy: "user"` on every field and file assignment the user's request changed → `apply --by-user` → `status`, and report. Same "never edit box files directly" rule.
- `README.md`: what Zoomout is (2 lines), requirements (Node ≥ 20), install (`/plugin marketplace add Hariom-Nagar211/Zoomout`, then install `zoomout@zoomout`), first use (`/zoomout:map`), regrouping in chat, the `refreshDescriptionsAfterTurn` setting, and that `.codemap/` should be committed while `.codemap/.local/` stays ignored.

- [ ] **Step 1: Failing tests** — `plugin-files.test.ts`: both manifests and `hooks.json` parse as JSON with the fields above; every hook command contains `bin/hook.mjs` and a mode that `hook.mjs` implements; each `SKILL.md` has a frontmatter `name` and `description`; every `zoomout.mjs <cmd>` mentioned in a skill is one of the six CLI commands. `naming.test.ts`: over `git ls-files` content **and** `git log --format=%B` on the current branch, the vendor and product names (built by concatenation) appear only as (a) the `<MANIFEST_DIR>` path segment in file paths and (b) the exact `<ROOT_VAR>` token inside `packages/plugin/hooks/hooks.json` and `packages/plugin/skills/*/SKILL.md`. Binary files are skipped.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Write the files.** Then run the host CLI's plugin-validate command on `packages/plugin` and on the repo root marketplace if available locally; paste its output in the report (do not commit it or reference it in tracked files).
- [ ] **Step 4: Run** full `npm test` for both workspaces → PASS.
- [ ] **Step 5: Commit** `feat(plugin): manifest, hooks, map and regroup skills, marketplace`

### Task 8: Hands-on check (the repo owner runs this; ~15 minutes)

Not automatable: it needs a real AI session. Record results (aggregate only) in `docs/superpowers/plans/2026-12-11-zoomout-plugin-results.md`.

1. Make a scratch copy of `packages/core/test/fixtures/mini-app` outside the repo, `git init` it, open it in VS Code.
2. In the assistant: `/plugin marketplace add <absolute path to this repo>`, then install `zoomout@zoomout`, restart the session.
3. Run `/zoomout:map`. Expect: `.codemap/boxes/*.json` created, `apply` succeeded, coverage 100%.
4. Rename one box by hand in its JSON to a user-set name (`"setBy": "user"`), run `/zoomout:map refresh` → the name survives.
5. Ask in chat: "move the services into the API box" → regroup skill runs, `apply --by-user`.
6. Ask for any small code edit → `.codemap/.local/events.jsonl` has `turn-start`, `edit`, `turn-end` lines for that turn.
7. Set `refreshDescriptionsAfterTurn: true`, make another edit → the assistant continues once to update descriptions, then stops (no loop).

Do not run this on the work repo: it would write `.codemap/` there. Using Zoomout on the work repo is a separate decision for the owner.
