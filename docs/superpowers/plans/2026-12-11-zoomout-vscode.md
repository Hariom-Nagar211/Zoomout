# Zoomout VS Code Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A VS Code extension that shows the committed `.codemap/` as a live, layered map in an editor tab. It marks what each AI turn changed (badges, notes, new and removed arrows, a turn list, Keep), puts a quiet dot on boxes edited outside the AI, and lets the user rename boxes, open code, see diffs, and hand a box to the AI.

**Architecture:** New workspace `packages/vscode`. All logic lives in plain TypeScript modules with no `vscode` import, so vitest can test them in Node:
- `MapModel`: index, map, file contents.
- `TurnLog`: turns read from hook events.
- `decorateView`: badges and notes for one view.
- `Controller`: navigation, panel state, user actions, behind an injected `Host` interface.

Only `src/vscodeHost.ts` and `src/extension.ts` touch the VS Code API. They handle watchers, the webview panel, diffs, the clipboard and commands. The webview is a React app (React Flow plus ELK layout). It only renders the `PanelState` it receives and sends back user actions. esbuild bundles the host (`dist/extension.cjs`) and the webview (`dist/webview.js`). `vsce` packages a `.vsix` that the user installs locally.

**Tech Stack:** TypeScript (strict), vitest, esbuild 0.28.2, `@zoomout/core` (workspace), React 19.3.1, `@xyflow/react` 13.1.0, elkjs 0.12.2, `@types/vscode` 1.94.0, `@vscode/vsce` 4.1.1.

**Spec:** `docs/superpowers/specs/2026-12-10-zoomout-design.md`. The relevant sections are §6.1 (extension), §6.2 (map, user edits, click to prompt, empty state), §6.4 (seeing a change), §6.5 (outdated marker) and §6.7 (privacy). Plan 2 (`docs/superpowers/plans/2026-12-11-zoomout-plugin.md`) defines the event file and the CLI. The core API is in `packages/core/src/index.ts`.

## Naming rule (binding, from the repo owner)

Same rule as Plan 2:
- The vendor's or product's name must not appear in tracked files or commit messages. Say "the AI", "the assistant" or "the AI's VS Code extension" instead.
- **One exception:** `<AI_FOCUS_COMMAND>`, the command ID of the AI's VS Code extension "Focus Input" command. It may appear only as the default value of the `zoomout.assistantFocusCommand` setting in `packages/vscode/package.json`. Its exact spelling is given in the task dispatch, never in docs or comments. If the owner declines this exception, the default is `""` and the README tells users to set it themselves.
- No `Co-Authored-By` or "Generated with" lines in commits or PRs.

## Global Constraints

- **Never calls the AI. No network:**
  - The webview loads only bundled local files.
  - Its CSP allows `default-src 'none'`, plus scripts by nonce, plus styles and fonts from the webview's own resource root.
- **Writes nothing unless `.codemap/` exists at the workspace root.** With `.codemap/` present, it writes only:
  - `.codemap/.local/turns.json`
  - `.codemap/.local/baseline/<sha1>.txt`
  - `.codemap/boxes/<id>.json`, and only when the user renames or removes a box
- **Workspace root:** the first workspace folder that contains `.codemap/`. If none does, the first workspace folder. If there are no folders, the extension stays idle.
- **Paths:** every path in state and messages is repo-relative POSIX. The main dev machine is Windows, so watcher paths arrive absolute with backslashes. Convert them with core `toPosix` and `relative`.
- **Limits** come from core:
  - `MAX_CHILD_BOXES = 7`, `MAX_LEAF_FILES = 25`, `MAX_LISTED_SYMBOLS = 15`
  - `MAX_NAME_CHARS = 40`, `MAX_DESCRIPTION_CHARS = 160`, `MAX_LABEL_CHARS = 30` (Task 1 exports these)
- **Event attribution (spec §6.4 "a file is by AI only if a PostToolUse event names it in that turn", widened by the shell decision in Plan 2):**
  - A file changed between a turn's `turn-start` and its `turn-end` counts as the AI's if that turn has an `edit` event naming the file, or if the turn has any `bash` event. The hook records the PowerShell tool as `bash` too.
  - Any other change is "edited outside AI".
  - Changes during the git quiet window count as neither.
- **Event ordering:** before a debounced batch of file changes is applied, all new lines of `events.jsonl` are read and handled first.
- **Second turn-end:** a turn can log two `turn-end` events with the same `session` and `turn` (after a Stop block). The second one recomputes that turn's record from the same before-snapshot and replaces it. It never adds a second record.
- **Fixed copy:**
  - Empty state: ``Run `/zoomout:map` in AI to build it.``
  - Loading: `Reading the code…`
  - Outside-AI dot tooltip: `Edited outside AI`
  - Inferred arrow legend: `AI's guess`
- **Debounce and windows:** file batch debounce is 300 ms. The git quiet window is 2,000 ms.
- **Dependencies:** pin exact versions, no `^`. The npm workspace root is `package.json` (`"workspaces": ["packages/*"]`).

## Review Focus

1. **A repo with no `.codemap/`** (including the work repo, opened read-only): the panel shows the empty-state text and nothing is written anywhere. → Task 6 test `writes nothing without .codemap`.
2. **Watcher batch vs event order:** a file batch can be applied before the `edit` event that names it arrives, or after. Either way it lands in the turn record at `turn-end`, not as an outside dot. → Task 3 tests `batch before edit event` and `batch after edit event`.
3. **Second turn-end after a Stop block,** with more shell work in between: one record for that turn, holding files from both parts. → Task 3 test `second turn-end replaces the record`.
4. **Branch switch during a session:** the checkout's file changes create no dots and no turn entries, the map reloads, and highlights clear. → Task 6 test `branch switch clears highlights quietly`.
5. **A file left with a syntax error, or deleted together with its box:**
   - The syntax-error file shows `~` and lists no removed symbols.
   - The deleted file counts on the nearest surviving ancestor box, with no crash.

   → Task 3 test `parse error hides removed symbols`, Task 4 test `owner box deleted`.

---

## File Structure

```
packages/core/src/limits.ts            # + MAX_NAME_CHARS, MAX_DESCRIPTION_CHARS, MAX_LABEL_CHARS
packages/core/src/proposal.ts          # use them
packages/vscode/
  package.json        # VS Code manifest + npm package "@zoomout/vscode"
  .vscodeignore  tsconfig.json  vitest.config.ts
  scripts/build.mjs   # esbuild host + webview, css, wasm -> dist/
  src/protocol.ts     # PanelState, WebviewMessage and shared types (imported by webview too)
  src/changes.ts      # shouldReindex
  src/model.ts        # MapModel, Snapshot
  src/events.ts       # EventsReader (incremental tail of events.jsonl)
  src/turns.ts        # Owner, TurnRecord, Highlights, ownerOf, TurnLog
  src/decorate.ts     # decorateView, decorateFile
  src/store.ts        # BaselineStore, loadHighlights, saveHighlights
  src/git.ts          # QuietWindow, resolveGitDir
  src/prompt.ts       # promptText
  src/controller.ts   # Host, Controller
  src/vscodeHost.ts   # VS Code Host, watchers, panel, baseline content provider
  src/extension.ts    # activate / deactivate
  webview/main.tsx  webview/App.tsx  webview/MapCanvas.tsx  webview/Sidebar.tsx  webview/FileList.tsx
  webview/layout.ts   # layoutView, layoutKey (pure, tested)
  webview/styles.css
  test/*.test.ts
README.md             # + VS Code panel section
.gitignore            # + packages/vscode/dist/, *.vsix
```

## Shared interfaces (defined in Tasks 2–6, used across tasks)

```ts
// src/model.ts
export interface Snapshot { index: StructureIndex; map: CodeMap; assignment: FileAssignment; contents: ReadonlyMap<string, string>; problems: MapProblem[]; }

// src/turns.ts
export interface Owner { chain: string[]; loose: boolean; }   // owning box id first, then ancestors up to the app box; loose = file sits in that area's Unsorted
export interface TurnFileChange extends FileChange { owner: Owner | null; baseline: string | null; parseError: boolean; } // baseline = sha1 of content before the turn; null for added files
export interface TurnEdge extends Edge { fromOwner: Owner | null; toOwner: Owner | null; }
export interface TurnRecord { turn: number; session: string; prompt: string; message: string; startedAt: string; endedAt: string;
  files: TurnFileChange[]; edgesAdded: TurnEdge[]; edgesRemoved: TurnEdge[]; }
export interface Highlights { v: 1; turns: TurnRecord[]; outside: Record<string, Owner | null>; }

// src/protocol.ts
export type Badge = '+' | '~' | '-';
export interface NodeDeco { badge: Badge | null; turns: number[]; note: string; changesInside: number; outside: boolean; outdated: boolean; }
export interface ViewDecorations { nodes: Record<string, NodeDeco>; ghosts: ViewNode[]; addedEdges: string[]; removedEdges: ViewEdge[]; } // addedEdges holds edgeKey(e)
export const edgeKey = (e: { from: string; to: string; kind: string }): string => `${e.from}|${e.to}|${e.kind}`;
export interface FileDeco { added: string[]; changed: string[]; removed: string[]; }   // symbol names
export interface TurnSummary { turn: number; prompt: string; message: string; boxesChanged: number; files: number; }
export interface PanelState {
  status: 'loading' | 'empty' | 'ready';
  problems: MapProblem[];
  crumbs: Array<{ id: string; label: string }>;      // root first; last = current
  view: View | null; deco: ViewDecorations | null;    // set when a box is open
  file: FileView | null; fileDeco: FileDeco | null;   // set when a file is open
  turns: TurnSummary[]; selectedTurn: number | null; outsideCount: number;
}
export type WebviewMessage =
  | { type: 'ready' } | { type: 'open'; id: string } | { type: 'crumb'; id: string }
  | { type: 'rename'; id: string; name: string } | { type: 'remove'; id: string }
  | { type: 'keep' } | { type: 'selectTurn'; turn: number | null }
  | { type: 'openSymbol'; path: string; line: number } | { type: 'openFile'; path: string }
  | { type: 'diff'; id: string } | { type: 'askAi'; id: string } | { type: 'tests'; id: string };
export type HostMessage = { type: 'state'; state: PanelState };
```

---

### Task 1: Core text limits

**Files:**
- Modify: `packages/core/src/limits.ts`, `packages/core/src/proposal.ts:9-11`
- Test: `packages/core/test/proposal.test.ts`

**Interfaces:**
- Produces: `MAX_NAME_CHARS = 40`, `MAX_DESCRIPTION_CHARS = 160`, `MAX_LABEL_CHARS = 30`, exported from `@zoomout/core`.

- [ ] **Step 1:** Add the test `limits are exported and used`. It checks that the three constants equal 40, 160 and 30. A proposal box whose 41-character AI-set name fails validation must produce an issue containing `(max 40)`.
- [ ] **Step 2:** Run `npx vitest run test/proposal.test.ts` in `packages/core`. Expected: FAIL (`MAX_NAME_CHARS` is undefined).
- [ ] **Step 3:** Move the three private constants from `proposal.ts` into `limits.ts` under the new exported names, and import them in `proposal.ts`.
- [ ] **Step 4:** Run `npm test` in `packages/core`. Expected: all tests pass (170 plus 1).
- [ ] **Step 5:** Commit: `feat(core): export name and description limits`.

---

### Task 2: Extension package, change filter and MapModel

**Files:**
- Create: `packages/vscode/package.json`, `tsconfig.json`, `vitest.config.ts`, `.vscodeignore`, `src/protocol.ts`, `src/changes.ts`, `src/model.ts`
- Modify: `.gitignore` (add `packages/vscode/dist/` and `*.vsix`)
- Test: `packages/vscode/test/changes.test.ts`, `test/model.test.ts`

**Interfaces:**
- Consumes: core `buildIndex`, `updateIndex`, `loadMap`, `assignFiles`, `diffIndex`, `setWasmDir`, `detectLang`, `toPosix`.
- Produces:
  - `shouldReindex(path: string, kind: 'create' | 'change' | 'delete', isDir: boolean): boolean`
  - `class MapModel`:
    - `static load(root: string): Promise<MapModel>`
    - `get snapshot(): Snapshot`
    - `applyFileChanges(paths: string[]): Promise<{ before: Snapshot; after: Snapshot; changes: FileChange[] }>`
    - `reloadMap(): Promise<void>`
    - `rebuild(): Promise<void>`
  - All of `src/protocol.ts` (the Shared interfaces block above).

**Package setup:**
- `package.json` (npm side):
  - `"name": "@zoomout/vscode"`, `"private": true`
  - `dependencies`: `"@zoomout/core": "0.0.1"`
  - `devDependencies`: `@types/node` 22.10.2, `typescript` 5.7.2, `vitest` 2.1.8, `esbuild` 0.28.2, `@types/vscode` 1.94.0
  - scripts: `test`, `build` (`node scripts/build.mjs`, added in Task 7)
- `package.json` (VS Code manifest fields, used in Task 8):
  - `"displayName": "Zoomout"`, `"publisher": "zoomout"`, `"version": "0.1.0"`
  - `"engines": { "vscode": "^1.94.0" }`, `"main": "./dist/extension.cjs"`
- `tsconfig.json` and `vitest.config.ts` copy the plugin package's `@zoomout/core` alias. tsconfig also sets `"jsx": "react-jsx"` and `"lib": ["ES2022", "DOM"]`, and includes `src`, `webview` and `test`.

- [ ] **Step 1: Write the failing tests.**
  - `changes.test.ts`:
    - `src/a.ts` change → true; `a.py` delete → true
    - `README.md` change → false; `README.md` delete → false
    - `.git/HEAD` → false; `.codemap/boxes/x.json` → false; `node_modules/x/y.js` → false
    - a directory create (`isDir` true) → true
    - a delete with no extension (`old-folder`) → true
  - `model.test.ts` (copy `packages/core/test/fixtures/mini-app` to a temp dir and write the 5 boxes used in `packages/plugin/test/hook.test.ts` (`app`, `frontend`, `backend`, `api`, `data`) with core `saveBox`):
    - `load` gives `snapshot.contents.get('backend/routers/items.py')` equal to the file text, and `snapshot.assignment.byFile` maps it to `api`
    - appending a function to that file, then `applyFileChanges(['backend/routers/items.py'])`, returns one `changed` FileChange with the new function in `symbolsAdded`, and the new text in `after.contents`
    - deleting the `frontend/lib` folder, then `applyFileChanges([abs path of frontend/lib])`, returns `removed` for both files under it and drops them from `after.contents`
    - `before` is the snapshot from before the call and is unchanged (same object references)
- [ ] **Step 2:** Run `npx vitest run` in `packages/vscode`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement `shouldReindex`.**
  - Ignore any path whose first segment is `.git`, `.codemap` or `node_modules`.
  - Otherwise, true when `detectLang(path)` is non-null, or `isDir` is true, or (`kind === 'delete'` and the last segment has no `.`).
- [ ] **Step 4: Implement `MapModel`.**
  - `load` and `rebuild`: `buildIndex(root)`, then read every indexed file as utf8 into `contents`, then `loadMap`, then `assignFiles`.
  - `applyFileChanges`:
    - converts paths to repo-relative POSIX
    - runs `updateIndex`
    - computes `diffIndex(before.index, after.index)`
    - re-reads contents only for `added` and `changed` paths, and deletes `removed` ones
    - reassigns, and returns a new `Snapshot` (never mutates the old one)
  - `reloadMap` reloads boxes and the assignment, and keeps the index.
  - `setWasmDir` is called by `extension.ts` (Task 8), not here; tests use core's default wasm location.
- [ ] **Step 5:** Run `npx vitest run`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(vscode): extension package, change filter and map model`.

---

### Task 3: Events reader and TurnLog

**Files:**
- Create: `packages/vscode/src/events.ts`, `src/turns.ts`
- Test: `test/events.test.ts`, `test/turns.test.ts`

**Interfaces:**
- Consumes: `Snapshot` (Task 2); core `parseEvents`, `ZoomoutEvent`, `diffIndex`, `diffEdges`, `ancestorsOf`.
- Produces:
  - `class EventsReader`:
    - `constructor(file: string)` starts at the file's current end
    - `readNew(): ZoomoutEvent[]`
  - `ownerOf(snap: Snapshot, path: string): Owner | null`
  - `class TurnLog`:
    - `constructor(h: Highlights, saveBaseline: (content: string) => string)`
    - `onEvent(e: ZoomoutEvent, snap: Snapshot): void`
    - `onFileBatch(changes: FileChange[], before: Snapshot, after: Snapshot, quiet: boolean): void`
    - `keep(): void`
    - `get highlights(): Highlights`
    - `isTracking(): boolean` (true while any turn is open)
- Turn rules: see the Global Constraints sections "Event attribution", "Second turn-end" and "Event ordering".

**Rules this task decides:**
- **`EventsReader`:**
  - It keeps a byte offset and a pending partial line.
  - If the file is now shorter than the offset (rotated or truncated), it restarts at 0.
  - A missing file returns `[]`.
- **`ownerOf`:**
  - A path in `assignment.byFile[path]` → `{ chain: ancestorsOf(map, id), loose: false }`.
  - A path in some `assignment.unsorted[area]` → `{ chain: ancestorsOf(map, area), loose: true }`.
  - Otherwise `null`.
- **TurnLog keeps one turn object per session.** Each holds `before: Snapshot`, `claimed: Set`, `ranShell`, `quietPaths: Set`, `prompt`, `startedAt` and `ended: boolean`.
- **`turn-start`:**
  - If the session's current turn object is still open, close it first, exactly as a `turn-end` with message `''` would.
  - Then create the new turn object with `before = snap`.
- **`edit` and `bash`:**
  - These apply only to the session's object when its `turn` number matches the event's.
  - They apply even after a first `turn-end`: the object stays until the session's next `turn-start`.
- **`turn-end`, computing the record:**
  - `changes = diffIndex(before.index, snap.index)`.
  - AI files are those where `(claimed.has(path) || ranShell) && !quietPaths.has(path)`.
  - Each AI file gets:
    - its owner: from `before` for removed files, from `snap` otherwise
    - its baseline: `saveBaseline(before.contents.get(path) ?? '')` for changed and removed files, `null` for added
    - `parseError`: `snap.index.files[path]?.parseError === true`. When true, empty `symbolsRemoved` and `symbolsChanged`.
  - Changed files that are neither AI nor quiet go to `outside[path]`.
  - AI files are deleted from `outside`.
  - The record keeps the `diffEdges` entries whose `from` or `to` is an AI file, with owners attached.
  - The record replaces any existing record with the same `session` and `turn`. Records stay sorted by `turn`.
- **`onFileBatch`:**
  - With `quiet`, add the paths to every open object's `quietPaths` and return.
  - Without `quiet`: if any turn object is open (not `ended`), do nothing (the decision happens at `turn-end`).
  - Otherwise set `outside[path] = ownerOf(after, path) ?? ownerOf(before, path)` for each change.
- **`keep`:** clears `turns` and `outside`, and keeps open turn objects.

- [ ] **Step 1: Write the failing tests.**
  - `events.test.ts`:
    - lines appended after construction are returned exactly once
    - a partial last line is returned only after its newline arrives
    - truncating the file restarts the read
    - a missing file returns `[]`
  - `turns.test.ts` (build snapshots with `MapModel` on the fixture, as in Task 2):
    - `edit-claimed change is the AI's`: start, edit `items.py`, change it, end. One record whose file has status `changed`, owner chain `['api','backend','app']`, and a baseline equal to the sha returned by `saveBaseline` for the old text.
    - `batch before edit event`: the batch is applied before the `edit` event → still AI's at end, `outside` empty.
    - `batch after edit event`: same result.
    - `unclaimed change in a turn is outside`: `outside` has the path, no record file.
    - `bash makes every change the AI's`.
    - `second turn-end replaces the record`: end; then a bash event and another change with the same turn number; end again. `turns.length === 1` and both files are in it.
    - `quiet batch is neither`.
    - `change with no open turn is outside`.
    - `parse error hides removed symbols`: replace a function with broken syntax. The file has `parseError: true` and empty `symbolsRemoved`.
    - `keep clears records and dots`.
    - `new turn-start closes an unfinished turn`.
- [ ] **Step 2:** Run `npx vitest run test/events.test.ts test/turns.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `EventsReader`, `ownerOf` and `TurnLog` per the rules above.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(vscode): read hook events and track AI turns`.

---

### Task 4: View decorations

**Files:**
- Create: `packages/vscode/src/decorate.ts`
- Test: `test/decorate.test.ts`

**Interfaces:**
- Consumes: `Highlights`, `Owner` (Task 3); `View`, `CodeMap`, `FileView`; core `boxNote`.
- Produces:
  - `decorateView(view: View, map: CodeMap, h: Highlights, opts: { turn: number | null; outdated: string[] }): ViewDecorations`
  - `decorateFile(path: string, h: Highlights, turn: number | null): FileDeco`
  - `nodeFor(view: View, map: CodeMap, owner: Owner | null, path: string): string | null`

**Rules this task decides:**
- **Filtering:** use only records with `turn === opts.turn` when `opts.turn` is set; otherwise use all records.
- **`nodeFor`:**
  - If `owner.chain[0] === view.boxId`, the node is `unsorted:<boxId>` when `loose`, else `path`.
  - Otherwise walk `owner.chain` and take the first id still in `map.boxes`. Then take that id's current `ancestorsOf` chain, find `view.boxId` at index `i > 0`, and return the entry at `i - 1`.
  - Return `null` when the view box is not an ancestor.
- **Per node** (over the mapped file changes):
  - `turns`: the sorted unique turn numbers.
  - `changesInside`: the number of distinct paths, for box nodes only.
  - **File badge:**
    - `-` if the latest change is `removed`
    - `+` if any change is `added` and the file is a node of the view
    - else `~`
  - **Box badge:**
    - `+` if every mapped change is `added` and their count equals `fileCount`
    - `-` if every change is `removed` and `fileCount === 0`
    - else `~`
  - **`note`:**
    - `boxNote(mapped changes, labels of other view nodes that receive newly added import edges from this node)`
    - if that is `''`, then `edited` (one file) or `edited N files`
    - append ` (syntax error)` when any mapped change has `parseError`
  - `outside`: any `outside` entry maps to the node.
  - `outdated`: the node id is in `opts.outdated`.
- **Ghosts:** a removed file whose `nodeFor` is the file path itself (its owner is the view box) becomes a ghost `ViewNode` with `kind: 'file'` and badge `-`.
- **Edges:**
  - A view edge is in `addedEdges` when every one of its `weight` underlying file edges is in the filtered `edgesAdded`: the count of added file edges mapped to `(from, to, kind)` equals `weight`.
  - A removed file edge mapped to a node pair that has no current view edge of that kind goes in `removedEdges` (deduplicated, weight 1).
- **`decorateFile`:** symbol names (`name()` for functions and methods, `Name` for classes) collected from the filtered records' entries for that path.

- [ ] **Step 1: Write the failing tests.** Build `Highlights` literals by hand, with views from core `buildView` on the fixture map:
  - `module change shows on the area and the module`: in the app view, `backend` gets `~`, `changesInside: 1`, `turns: [3]`, and a note containing ``added `ping()` ``.
  - `added file in the open box gets plus`.
  - `removed file becomes a ghost`.
  - `edited file with no symbol change still badges`: note `edited`.
  - `owner box deleted`: a removed file's chain `['gone','backend','app']`, where `gone` is not in the map → counts on `backend` in the app view.
  - `turn filter`.
  - `new arrow is marked only when all its file edges are new`.
  - `removed arrow is listed`.
  - `outside dot`.
  - `outdated flag`.
  - `decorateFile lists symbol names`.
- [ ] **Step 2:** Run `npx vitest run test/decorate.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement per the rules above.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(vscode): badges, notes and arrow changes for a view`.

---

### Task 5: Baseline store, saved highlights and git quiet window

**Files:**
- Create: `packages/vscode/src/store.ts`, `src/git.ts`
- Test: `test/store.test.ts`, `test/git.test.ts`

**Interfaces:**
- Produces:
  - `class BaselineStore`:
    - `constructor(root: string)`
    - `put(content: string): string` (sha1 hex of the utf8 content; writes `.codemap/.local/baseline/<sha>.txt` once)
    - `get(sha: string): string | null`
    - `clear(): void`
  - `loadHighlights(root: string): Highlights` (returns empty `{ v: 1, turns: [], outside: {} }` when the file is missing, invalid, or not `v: 1`)
  - `saveHighlights(root: string, h: Highlights): void` (write to a temp file, then rename, to `.codemap/.local/turns.json`)
  - `class QuietWindow`:
    - `constructor(ms = 2000)`
    - `mark(now: number): void`
    - `isQuiet(now: number): boolean`
  - `resolveGitDir(root: string): string | null`:
    - `.git` is a directory → that directory
    - `.git` is a file `gitdir: <p>` → `<p>`, resolved against `root`
    - otherwise `null`

- [ ] **Step 1: Write the failing tests.**
  - put and get round-trip; the same content is written once; `get` on an unknown sha → `null`; `clear` empties the folder
  - highlights round-trip; a corrupt `turns.json` → empty highlights
  - `QuietWindow`: quiet at `mark + 1999`, not quiet at `mark + 2000`
  - `resolveGitDir` for a directory, a `gitdir:` file, and none
- [ ] **Step 2:** Run `npx vitest run test/store.test.ts test/git.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. The store writes nothing until the first `put` or `save` call. Callers only construct it when `.codemap/` exists.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(vscode): baseline store, saved highlights, git quiet window`.

---

### Task 6: Controller

**Files:**
- Create: `packages/vscode/src/prompt.ts`, `src/controller.ts`
- Test: `test/prompt.test.ts`, `test/controller.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5; core `loadMap`, `saveBox`, `deleteBox`, `buildView`, `buildFileView`, `ancestorsOf`, `outdatedBoxes`, `boxFingerprints`, `Fingerprints`, `MAX_NAME_CHARS`.
- Produces:
  - `promptText(box: Box, files: string[]): string`
  - The `Host` interface:
    - `post(state: PanelState): void`
    - `openFile(path: string, line?: number): Promise<void>`
    - `showChanges(title: string, items: Array<{ path: string; baseline: string | null; exists: boolean }>): Promise<void>`
    - `copyAndFocusAi(text: string): Promise<void>`
    - `pickFile(title: string, paths: string[]): Promise<void>`
    - `confirm(message: string): Promise<boolean>`
    - `showError(message: string): void`
  - `class Controller`:
    - `constructor(root: string, host: Host)`
    - `start(): Promise<void>`
    - `onEvents(events: ZoomoutEvent[]): Promise<void>`
    - `onFiles(paths: string[], quiet: boolean): Promise<void>`
    - `onMapChanged(): Promise<void>`
    - `onBranchSwitch(): Promise<void>`
    - `rebuild(): Promise<void>`
    - `handle(msg: WebviewMessage): Promise<void>`
    - `get state(): PanelState`

**Rules this task decides:**
- **Serialising:** every public method runs on one promise queue, so calls never interleave.
- **`start`:**
  - Without `.codemap/boxes/`: status `empty`. It loads no index, constructs no store, and writes nothing. `onMapChanged` later starts normally if boxes appear.
  - With `.codemap/boxes/`: post `loading`, then load the `MapModel`, then `loadHighlights`, then post `ready`.
- **`onFiles`:** `model.applyFileChanges`, then `turnLog.onFileBatch`, then `saveHighlights`, then post.
- **`onEvents`:** `turnLog.onEvent` for each event with the current snapshot, then save, then post.
- **`onBranchSwitch`:** `reloadMap`, `turnLog.keep()`, `store.clear()`, save, post.
- **Navigation:**
  - The controller starts at the box whose `parent` is `null`.
  - If the current box disappears, it moves to its nearest existing ancestor, or to the root.
  - Crumbs are the reversed `ancestorsOf` chain, plus the file's base name when a file is open.
  - `outdated` comes from `.codemap/.local/fingerprints.json` through `outdatedBoxes(fp, boxFingerprints(...))`, or `[]` when the file is missing or unreadable.
  - Each `TurnSummary` has:
    - `boxesChanged`: the number of distinct `owner.chain[0]` values among the record's files, nulls skipped
    - `files`: the length of the record's `files`
    - `prompt` and `message`: the record's text, as is
- **Messages:**
  - `open`:
    - box id → open that box
    - file path → open the file view
    - `unsorted:*` and ghost ids → ignored
  - `crumb` → open that box.
  - `rename`:
    - trim the name; reject an empty name, a name over `MAX_NAME_CHARS`, or one containing a newline, with `showError`
    - otherwise `saveBox` with `name: { value, setBy: 'user' }`, then reload
  - `remove`:
    - only for a box flagged `empty-user-box` that has no child boxes
    - `confirm('Remove the empty box "<name>"?')`, then `deleteBox`
  - `keep`: `turnLog.keep()`, `store.clear()`, save, post.
  - `selectTurn`: set the filter.
  - `openSymbol` and `openFile`: `host.openFile`.
  - `diff`:
    - collect the node's paths from the filtered records
    - per path, use the baseline from its earliest record and `exists` from the current index
    - call `host.showChanges('Zoomout: <label>', items)`
  - `askAi`: `host.copyAndFocusAi(promptText(box, its current files))`.
  - `tests`: test files with an import edge into the node's files → `host.pickFile('Tests for <label>', sorted paths)`.
- **`promptText`:**
  - The first line is `Box "<name>": <description>`.
  - Then `Files:`, then one `@<path>` per line, at most 50.
  - Past 50, the last line is `+N more files`.

- [ ] **Step 1: Write the failing tests.** Use a fake `Host` that records calls, on a temp copy of the fixture with the 5-box map.
  - `prompt.test.ts`: the exact text for a 2-file box; the cap at 50 files.
  - `controller.test.ts`:
    - `writes nothing without .codemap`: on a fixture copy without a map, the state is `empty`. After `start`, `onFiles` and `onEvents`, the temp dir's file list is byte-identical to before.
    - `opens the app view` (crumbs `[{ id: 'app' }]`).
    - `drills into a box and a file` (`file.symbols` filled).
    - `turn flow`: turn-start event, edit event, file change, turn-end event → `turns[0].boxesChanged === 1` and `deco.nodes.backend.badge === '~'`.
    - `rename saves a user-set name`: the box file has `setBy 'user'`.
    - `rename rejects a 41-character name`.
    - `keep clears highlights and baselines`.
    - `branch switch clears highlights quietly`: `onFiles(..., true)` then `onBranchSwitch()` → no turns, `outsideCount === 0`.
    - `diff sends baselines`.
    - `askAi copies the prompt`.
    - `remove asks first`.
- [ ] **Step 2:** Run `npx vitest run test/prompt.test.ts test/controller.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement per the rules above.
- [ ] **Step 4:** Run `npx vitest run`. Expected: all `packages/vscode` tests pass.
- [ ] **Step 5:** Commit: `feat(vscode): controller for navigation, turns and box actions`.

---

### Task 7: Webview UI and build

**Files:**
- Create:
  - `packages/vscode/scripts/build.mjs`
  - `webview/main.tsx`, `App.tsx`, `MapCanvas.tsx`, `Sidebar.tsx`, `FileList.tsx`
  - `webview/layout.ts`, `webview/styles.css`
- Modify: `packages/vscode/package.json`:
  - add dependencies `react` 19.3.1, `react-dom` 19.3.1, `@xyflow/react` 13.1.0, `elkjs` 0.12.2
  - add devDependencies `@types/react` 19.3.3, `@types/react-dom` 19.3.0
  - set the `build` script
- Test: `test/layout.test.ts`, `test/build.test.ts`

**Interfaces:**
- Consumes: `PanelState`, `WebviewMessage`, `HostMessage`, `edgeKey` from `src/protocol.ts`.
- Produces:
  - `layoutKey(nodeIds: string[], edges: Array<{ from: string; to: string }>): string`
  - `layoutView(nodeIds: string[], edges: Array<{ from: string; to: string }>): Promise<Record<string, { x: number; y: number }>>`
  - `dist/extension.cjs`, `dist/webview.js`, `dist/webview.css`, `dist/wasm/*.wasm`

**Layout ([call], so positions stay stable):**
- elkjs `elk.bundled.js` with `elk.algorithm: layered` and `elk.direction: DOWN`.
- `elk.spacing.nodeNode: 40` and `elk.layered.spacing.nodeNodeBetweenLayers: 60`.
- `elk.layered.considerModelOrder.strategy: NODES_AND_EDGES`.
- Every node is 220 × 96.
- Inputs are sorted by id and by `from|to`.
- `App` reruns layout only when `layoutKey` changes, so a badge or text change never moves a box.

**UI:**
- **Header:**
  - crumbs, each clickable
  - a turn selector: `All turns` plus each `Turn N`
  - a `Keep` button showing the change count, disabled when there are no turns and no outside dots
- **Canvas (React Flow):**
  - shows `box` and `unsorted` nodes, plus ghosts
  - when the view has only `file` nodes, `FileList` shows them as a compact grid of small boxes instead of a graph
  - in mixed views, files appear as a `FileList` strip under the canvas
- **Node card:**
  - the label, with a pencil button for inline rename: Enter saves, Esc cancels, at most 40 characters
  - a one-line description
  - `N files · M tests`, where clicking `M tests` sends `tests`
  - chips: `needs regrouping`, `outdated description`, and a `Remove this box?` button for `empty-user-box`
  - the badge with turn numbers (`~ 3, 5`), the note line, `N changes inside`, and a dot with the tooltip `Edited outside AI`
- **Interactions:** single click selects and fills the sidebar; double click sends `open`.
- **Edge styles:**
  - `import`: solid
  - `call`: solid with an arrowhead
  - `inferred`: dashed grey with the legend `AI's guess`
  - an added edge (`addedEdges`) is dashed green; a removed edge is dashed red
- **Sidebar:**
  - **Details tab:** name, description, note, and buttons `Open`, `Ask AI`, `Show diff` (only with a badge) and `Show tests`.
  - **Turns tab:** one row per turn: `Turn N · <prompt, first 80 chars> · K boxes changed`. Selecting a row sends `selectTurn` and shows that turn's `message` once, in the row.
- **File view:**
  - symbols listed with kind, name and lines, then `+N more`
  - added and changed symbols marked; removed names listed under `Removed:`
  - clicking a symbol sends `openSymbol`
- **Empty, loading and problems:**
  - `status: 'empty'` and `'loading'` show the fixed copy.
  - `problems` show a banner, `Some map files could not be read:`, listing them.
- **Styling:** colours come only from VS Code theme variables (`--vscode-*`).

**`build.mjs`:**
- host build: `src/extension.ts` → `dist/extension.cjs`, with `format: 'cjs'`, `platform: 'node'`, `target: 'node20'`, `external: ['vscode']`, and the `@zoomout/core` alias to core `src/index.ts`
- webview build: `webview/main.tsx` → `dist/webview.js`, with `format: 'iife'`, `platform: 'browser'`, `jsx: 'automatic'`, `minify: true`
- css: `@xyflow/react/dist/style.css` followed by `webview/styles.css` → `dist/webview.css`
- wasm: the same five `.wasm` files `packages/plugin/scripts/bundle.mjs` copies → `dist/wasm/`

- [ ] **Step 1: Write the failing tests.**
  - `layout.test.ts`:
    - the same input gives identical positions
    - `layoutKey` ignores order
    - no two nodes overlap (220 × 96 boxes)
    - 7 nodes and 6 edges lay out in under 2 s
  - `build.test.ts`:
    - `node scripts/build.mjs` exits 0 and writes all four outputs
    - `dist/webview.js` contains no `http://` or `https://` URL other than `http://www.w3.org/`
- [ ] **Step 2:** Run `npx vitest run test/layout.test.ts test/build.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `layout.ts`, the components and `build.mjs`.
  - `main.tsx` uses `acquireVsCodeApi()`, posts `ready` on load, and renders on each `state` message.
  - Also create `src/extension.ts` as a stub exporting no-op `activate()` and `deactivate()`, so the host build has an entry point. Task 8 fills it in.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc -p packages/vscode --noEmit`. Expected: PASS, no type errors.
- [ ] **Step 5:** Commit: `feat(vscode): map webview with layout, details and turn list`.

---

### Task 8: VS Code host, extension entry, packaging and README

**Files:**
- Create: `packages/vscode/src/vscodeHost.ts`, `src/extension.ts`
- Modify:
  - `packages/vscode/package.json`: contributes, activation, the `package` script, and devDependency `@vscode/vsce` 4.1.1
  - `README.md`
- Test: `test/manifest.test.ts`, `test/naming.test.ts`

**Interfaces:**
- Consumes: `Controller`, `Host`, `EventsReader`, `QuietWindow`, `resolveGitDir`, `BaselineStore`, `shouldReindex`; core `setWasmDir`, `EVENTS_FILE`.
- Produces: the installed extension.

**Manifest:**
- `"activationEvents": ["workspaceContains:.codemap/boxes"]`
- Commands:
  - `zoomout.open`, "Zoomout: Open Map"
  - `zoomout.rebuild`, "Zoomout: Rebuild Index"
- Configuration `zoomout.assistantFocusCommand`:
  - type `string`, default `<AI_FOCUS_COMMAND>` (see the Naming rule)
  - description: `Command run after "Ask AI" copies a box to the clipboard, to focus the AI's chat input.`
- Script `"package": "npm run build && vsce package --no-dependencies -o zoomout.vsix"`.
- `.vscodeignore` keeps only `dist/**`, `package.json` and `README.md`.

**`extension.ts` / `vscodeHost.ts`:**
- **Activation:**
  - `setWasmDir(<extension>/dist/wasm)`
  - pick the root (Global Constraints)
  - create the `Controller` and call `start()`; tracking runs even while the panel is closed
  - add a status bar item `$(map) Zoomout` that runs `zoomout.open`
- **Panel:**
  - `zoomout.open` creates or reveals one `WebviewPanel` in `ViewColumn.One`, with `enableScripts` and `localResourceRoots: [dist]`
  - HTML: CSP meta (Global Constraints), `dist/webview.css`, then `dist/webview.js` with a nonce
  - `ready` posts the current state; every later state change is posted
- **Watchers:**
  - **Workspace files:** `createFileSystemWatcher(new RelativePattern(root, '**/*'))`.
    - Convert each path to repo-relative POSIX.
    - On create, `stat` to learn whether it is a directory.
    - Keep paths that pass `shouldReindex`.
    - Debounce 300 ms. On flush: `controller.onEvents(reader.readNew())`, then `controller.onFiles(paths, quiet.isQuiet(Date.now()))`.
  - **`EVENTS_FILE`:** change or create → `controller.onEvents(reader.readNew())`.
  - **`.codemap/boxes/*.json`, `.codemap/settings.json`, `.codemap/.local/fingerprints.json`:** debounce 300 ms, then `onMapChanged()`.
  - **Git:** when `resolveGitDir(root)` is non-null, watch `HEAD` and `refs/**` under it (a `RelativePattern` on its URI).
    - Any change → `quiet.mark(Date.now())`.
    - If the text of `HEAD` differs from the last read → `onBranchSwitch()`.
- **Host methods:**
  - `openFile`: `showTextDocument` with the selection at `line - 1`.
  - `showChanges`:
    - left side: a `zoomout-baseline:/<sha>/<path>` URI served by a registered `TextDocumentContentProvider` that reads `BaselineStore.get`; an empty document for added files
    - right side: the file URI; an empty document for removed files
    - runs `vscode.changes` with `[[fileUri, left, right], ...]`; if that command throws, runs `vscode.diff` for each file (at most 10)
  - `copyAndFocusAi`:
    - `env.clipboard.writeText(text)`
    - runs the configured focus command when it is non-empty, ignoring errors
    - `showInformationMessage('Copied the box to the clipboard. Paste it into the AI chat.')`
  - `pickFile`: a quick pick; the chosen file opens.
  - `confirm`: a modal warning with a `Remove` button.
- **`zoomout.rebuild`:** `controller.rebuild()`.
- **`deactivate`:** dispose all watchers.

**Click to prompt ([call]):** the extension does not try to type into the AI's chat input. The AI's VS Code extension contributes no command documented to accept text from another extension (its contributed commands were checked on 2026-12-11), so v1 uses the spec's fallback: copy the text, then focus the input.

**README:**
- Replace "A VS Code panel to browse the map is planned (upcoming)…" with a `## VS Code panel` section:
  - build and install: `npm run package -w @zoomout/vscode`, then `code --install-extension packages/vscode/zoomout.vsix`
  - open: `Zoomout: Open Map`
  - what the badges, dots, Keep, turn list and Ask AI do (one line each)
  - that the extension never calls the AI and writes only inside `.codemap/`

- [ ] **Step 1: Write the failing tests.**
  - `manifest.test.ts`:
    - `engines.vscode === '^1.94.0'` and `main === './dist/extension.cjs'`
    - both commands are contributed
    - `activationEvents` equals `["workspaceContains:.codemap/boxes"]`
    - the configuration default is a non-empty string
    - `.vscodeignore` excludes `src/`, `webview/` and `test/`
  - `naming.test.ts`: `git grep -i -n` for the vendor and product names (taken from the dispatch, passed through env vars `ZO_FORBIDDEN_1` and `ZO_FORBIDDEN_2`, never written in the test file) over `packages/vscode` and `README.md`. Expect exactly one match: the default line in `packages/vscode/package.json`. Expect zero if the owner declined the exception.
- [ ] **Step 2:** Run `npx vitest run test/manifest.test.ts test/naming.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `vscodeHost.ts`, `extension.ts`, the manifest fields, `.vscodeignore` and the README section.
- [ ] **Step 4:** From the repo root, run:
  - `npm test --workspaces`
  - `npx tsc -p packages/core --noEmit`
  - `npx tsc -p packages/plugin --noEmit`
  - `npx tsc -p packages/vscode --noEmit`
  - `npm run package -w @zoomout/vscode`

  Expected: all tests pass, no type errors, and `packages/vscode/zoomout.vsix` exists.
- [ ] **Step 5:** Commit: `feat(vscode): VS Code host, panel, watchers and packaging`.

---

### Task 9: Hands-on check (repo owner, in VS Code)

This is done by the repo owner in their personal test project, never in the work repo. Record results in the PR description.

- [ ] **Step 1:** Build and install the extension:
  - `npm run package -w @zoomout/vscode`
  - `code --install-extension packages/vscode/zoomout.vsix`
  - reload VS Code
- [ ] **Step 2:** Open the test project and run `Zoomout: Open Map`. Expected:
  - the map opens in the middle editor area within about 5 s
  - the app box's areas are laid out, and arrows show; `AI's guess` arrows look different
- [ ] **Step 3:** Navigation:
  - double-click an area, then a module, then a file → the symbol list shows
  - click a function → the editor opens at that line
- [ ] **Step 4:** Rename a box with the pencil → `.codemap/boxes/<id>.json` has `"setBy": "user"` for the name.
- [ ] **Step 5:** In the AI chat, ask for a small change. Expected:
  - `~` badges and notes on the changed boxes, labelled with the turn number
  - a turn row with the prompt
  - `Show diff` opens the changes view
- [ ] **Step 6:** Ask for a change that runs a shell command, such as "run the tests and fix any failure". Expected: shell-made changes are badged as the AI's.
- [ ] **Step 7:** Hand-edit a file → a quiet `Edited outside AI` dot, with no turn row.
- [ ] **Step 8:** `Keep` → all highlights and dots clear.
- [ ] **Step 9:** `git switch` to another branch and back → no badges or dots, and the map reloads.
- [ ] **Step 10:** `Ask AI` on a box → the clipboard holds the box text, and the AI's chat input gets focus.
- [ ] **Step 11:** Open a folder with no `.codemap/` → the empty-state text shows, and `git status` shows nothing new.
