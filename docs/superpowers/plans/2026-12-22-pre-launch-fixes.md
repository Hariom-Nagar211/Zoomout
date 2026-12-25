# Pre-launch Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every turn in the list changed something, every file the AI changes lights up, and a project without a map gets one drawn from its folders.

**Architecture:** Code files stay in core's `StructureIndex`, unchanged. The panel's `Snapshot` gains a second record, `others`, for files the index does not hold; `TurnLog` diffs both and gives every changed file one owner box. The folder map is a pure core function whose result the panel holds in memory, with no `TurnLog`, so nothing can be written.

**Tech Stack:** TypeScript (strict), vitest 2.1.8, React 19, `@xyflow/react`, esbuild. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-22-pre-launch-fixes-design.md`

## Global Constraints

- No AI vendor or product names in tracked files or commit messages; no attribution lines. `packages/plugin/test/naming.test.ts` checks this.
- After any change to `packages/core`, run `npm run bundle -w packages/plugin` and commit `packages/plugin/bin/zoomout.mjs`.
- Write nothing in a project without `.codemap/`. The extension never uses the network or calls an AI.
- File counts, coverage, outdated markers and the saved map format do not change.
- Limits: 7 boxes per view, 1 MB per file for text, 50 MB of other-file text in total, 5,000 code files for the folder map.
- Paths in state and messages are repo-relative POSIX. The main dev machine is Windows.
- Keep edits to `packages/vscode/webview/MapCanvas.tsx` small (issue #18 is being worked on there).
- Run one package with `npm test -w packages/<name>`; run `npm test` before each PR.
- Every push needs the owner's OK. Ship parts A, B and C together as 0.2.0.

## Review Focus

1. **The AI guts a test, import line included.** It must still light up the box it used to test, not fall back to its folder. → Task 4, `a test that lost its imports keeps its old box`.
2. **Windows reports a folder as "changed" whenever a file inside it changes.** That must not re-read the whole folder. → Task 3, `a changed folder is ignored`.
3. **A project with a folder named `app`** (every Next.js project). Its box must not collide with the root box's id `app`. → Task 7, `a folder named app gets its own id`.
4. **A code file grows past 1 MB.** It moves from the index to the other files, and must show as one changed file, not a removal plus an addition. → Task 3, `a file crossing the size limit is one change`.
5. **The AI saves the map one box file at a time while the folder map is open.** The panel must not go blank halfway. → Task 8, `keeps the folder map until the app box loads`.

---

## Part A — Empty turns (branch `fix/empty-turns`)

### Task 1: Record only turns that changed something

**Files:**
- Modify: `packages/vscode/src/turns.ts` (`finish`), `packages/vscode/src/store.ts` (`loadHighlights`), `packages/vscode/src/controller.ts` (`onEvents`)
- Test: `packages/vscode/test/{turns,store,controller}.test.ts`

**Interfaces:**
- Produces: `Highlights.turns` never holds a record whose `files` is empty.

- [x] **Step 1: Write the failing tests**
  - `turns.test.ts`, `a turn that changed nothing is not recorded`: start, end → `h.turns` is `[]` and `isTracking()` is `false`.
  - `turns.test.ts`, `a second turn-end with no changes left removes the record`: start, edit ITEMS, touch, end → 1 record; restore the old text, end again → `[]`.
  - `store.test.ts`, `drops saved turns that changed nothing`: save one record with a file and one without → only the first loads; `outside` is kept.
  - `controller.test.ts`, `goes back to all turns when the selected turn disappears`: run a turn, select it, restore the file, second end → `turns` is `[]`, `selectedTurn` is `null`.
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: these four fail.
- [x] **Step 3: Implement.** `finish` adds the record only when `files.length > 0`, after removing any earlier record of the same session and turn. `loadHighlights` filters out turns whose `files` is not a non-empty array. `onEvents` resets the filter to `'all'` when no turn has that number.
- [x] **Step 4: Update tests that expected empty records.** `quiet batch is neither` and `ignores edit events for a stale turn number` expect `h.turns` to be `[]`; `new turn-start closes an unfinished turn` ends with turns `[1]`; the two-session test expects only the record holding ITEMS; the store round-trip sample gets a file.
- [x] **Step 5: Run `npm test`.** Expected: all pass.
- [x] **Step 6: Commit** `fix(vscode): leave out turns that changed nothing`

---

## Part B — Invisible changes (branch `feat/show-every-change`)

### Task 2: Core lists other files and places a path

**Files:**
- Modify: `packages/core/src/scan.ts`, `packages/core/src/map/assign.ts`, `packages/core/src/diff.ts`, `packages/core/src/types.ts`, `packages/core/src/index.ts`
- Test: `packages/core/test/{scan,assign,diff}.test.ts`

**Interfaces:**
- Produces:
  - `listOtherFiles(root: string): Promise<string[]>`: listed files that `listSourceFiles` leaves out, sorted; includes code files over `MAX_FILE_BYTES`; excludes `node_modules`, `.codemap`, ignored files and non-files.
  - `placeFile(map: CodeMap, assignment: FileAssignment, path: string): { box: string; loose: boolean } | null`: pattern match first (`loose: false`), then the area sharing the most leading folders, then `app` (`loose: true`); `null` when there is no `app` box.
  - `noteParts(changes: FileChange[], newImportsFromBoxes: string[]): string[]`: the uncut parts; `boxNote` joins them exactly as today.
  - `ViewNode.kind` gains `'project'`.

- [x] **Step 1: Write the failing tests**
  - `listOtherFiles`: a repo with `a.ts`, `style.css`, `package.json`, ignored `out.log` and a 1,000,001-byte `big.ts` → `['.gitignore', 'big.ts', 'package.json', 'style.css']`.
  - `placeFile` on a map with area `web` (`web/src/**`): `web/src/a.css` → `{ box: 'web', loose: false }`; `web/package.json` → `{ box: 'web', loose: true }`; `package.json` → `{ box: 'app', loose: true }`; empty map → `null`.
  - `placeFile` agrees with `assignFiles` for every file of the `mini-app` fixture that has a box.
- [x] **Step 2: Run `npm test -w packages/core`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** Extract the per-file choice and the area fallback out of `assignFiles` and share them, so the two rankings cannot drift.
- [x] **Step 4: Bundle, then run `npm test`.** Expected: all pass, existing `assignFiles` and `boxNote` tests untouched.
- [x] **Step 5: Commit** `feat(core): list non-code files and place any path on the map`

### Task 3: The panel's snapshot holds other files

**Files:**
- Create: `packages/vscode/src/others.ts`
- Modify: `packages/vscode/src/model.ts`, `packages/vscode/src/changes.ts`, `packages/vscode/src/extension.ts` (`onFile`)
- Test: create `packages/vscode/test/others.test.ts`; modify `model.test.ts`, `changes.test.ts`

**Interfaces:**
- Consumes: `listOtherFiles`.
- Produces:
  - `interface OtherFile { hash: string; text: string | null }`; `MAX_OTHER_TEXT_BYTES = 50_000_000`.
  - `Snapshot.others: ReadonlyMap<string, OtherFile>`.
  - `diffSnapshots(before: Snapshot, after: Snapshot): FileChange[]` in `model.ts`: `diffIndex` plus the other files, sorted by path, other files with empty symbol lists. A path that moves between the two is one `'changed'` entry.
  - `applyFileChanges` keeps its shape; its `changes` now come from `diffSnapshots`.

- [x] **Step 1: Write the failing tests**
  - `others`: a CSS file has its text; a file with a NUL byte in its first 8,000 bytes and one over 1 MB have `text: null` and a hash that changes when they do; text past the total cap is `null` but still hashed.
  - `model`: editing, adding and deleting `style.css` each give one change with the right status; deleting a folder of SQL files gives one `'removed'` per file; an ignored file gives none; `a file crossing the size limit is one change`.
  - `model`: an ignored path reported twice lists the repo's files once; after `.gitignore` changes, it is looked up again.
  - `changes`: `style.css` and `package.json` → `true`; `.git/x`, `.codemap/x`, `node_modules/x` → `false`; `a changed folder is ignored` (`shouldReindex('src', 'change', true)` → `false`); a created or deleted folder → `true`.
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** Hash with sha1 of the bytes, or `size:mtimeMs` over 1 MB. `applyFileChanges` passes `updateIndex` only code files, indexed files, folders and missing paths, so a CSS edit never re-parses code. `onFile` checks for a folder on `change` as well as `create`.
- [x] **Step 4: Run `npm test -w packages/vscode`.** Expected: all pass.
- [x] **Step 5: Commit** `feat(vscode): keep track of files the code index leaves out`

### Task 4: Turns record tests and other files with an owner

**Files:**
- Modify: `packages/vscode/src/turns.ts`, `packages/vscode/src/store.ts`
- Test: `packages/vscode/test/{turns,store}.test.ts`

**Interfaces:**
- Consumes: `diffSnapshots`, `placeFile`, `Snapshot.others`.
- Produces:
  - `Owner` gains `project?: true`, set on tests and other files placed by folder.
  - `TurnFileChange` gains `kind: 'code' | 'test' | 'other'` and `noDiff?: true`.
  - `ownerOf(snap, path)` covers all three kinds. `codeOwnerOf(snap, path)` is today's `ownerOf`; edges use it, so tests never draw arrows.

- [x] **Step 1: Write the failing tests**
  - A CSS edit named by an `edit` event: `kind: 'other'`, its box as owner, baseline = sha of the old text. An image: `noDiff: true`, `baseline: null`.
  - `package.json`: `owner: { chain: ['app'], loose: true, project: true }`.
  - `backend/tests/test_items.py`: the owner is the box holding most of the files it imports; a tie goes to the box closest by folder, then the smaller id.
  - `a test that lost its imports keeps its old box`.
  - A test that gains an import adds nothing to `edgesAdded` with a non-null owner.
  - A hand edit to `style.css` lands in `outside` with an owner.
  - `store`: a saved record without `kind` loads as `'code'`.
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** For a test: imports in the before snapshot, else in the after snapshot, else the owner its highlights already have, else `placeFile` (order changed after review).
- [x] **Step 4: Run `npm test -w packages/vscode`.** Expected: all pass.
- [x] **Step 5: Commit** `feat(vscode): record changes to tests, styles, config and other files`

### Task 5: Badges, notes and the "Project files" box

**Files:**
- Modify: `packages/vscode/src/decorate.ts`, `packages/vscode/src/protocol.ts`, `packages/vscode/src/controller.ts` (`build`)
- Test: `packages/vscode/test/decorate.test.ts`

**Interfaces:**
- Consumes: `Owner.project`, `TurnFileChange.kind`, `noteParts`.
- Produces:
  - `ViewDecorations.extras: ViewNode[]`: rows (`kind: 'file'`) for highlighted tests and other files directly in the open box, plus at most one `{ id: 'project:<boxId>', kind: 'project', label: 'Project files' }` whose `fileCount` is its number of highlighted files.
  - `decorateView` options gain `exists: (path: string) => boolean`. Removed files stay in `ghosts`.

- [x] **Step 1: Write the failing tests**
  - Notes, exact text:
    - ``edited `styles.css` ``, ``new file `schema.sql` ``, ``deleted `old.css` ``
    - ``test changed: `refund.test.ts` ``, ``new test: `a.test.ts` ``, ``deleted test: `a.test.ts` ``; mixed or several: `3 tests changed`
    - five code parts and one test: three parts, then ``, +2 more; test changed: `refund.test.ts` ``
    - a code edit that touched no symbol, next to a CSS edit: ``edited `a.ts`, edited `styles.css` ``; alone it stays `edited`
  - Badges: a box whose code is unchanged but whose test changed → `~`; a new box with all its code and a test added → `+`; a box where only a CSS file was added → `~`; "Project files" with only additions → `+`.
  - `package.json` in the app view gives the project node; `web/package.json` gives the badge on `web` in the app view, and the project node inside `web`.
  - A hand-edited `package.json` gives the project node a dot and no badge.
  - No highlights → `extras` is `[]`.
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** A box is `+` when every change is `'added'`, at least one is code, and the code changes cover `fileCount`; `-` when every change is `'removed'`, at least one is code, and `fileCount` is 0.
- [x] **Step 4: Run `npm test -w packages/vscode`.** Expected: all pass.
- [x] **Step 5: Commit** `feat(vscode): light up boxes for tests and other files`

### Task 6: Open and diff them in the panel

**Files:**
- Modify: `packages/vscode/src/controller.ts`, `packages/vscode/src/vscodeHost.ts`, `packages/vscode/webview/{App,Sidebar,Card}.tsx`, `packages/vscode/webview/select.ts`, `README.md`, `packages/vscode/README.md`
- Test: `packages/vscode/test/{controller,card,filelist}.test.ts`

**Interfaces:**
- Consumes: `ViewDecorations.extras`.
- Produces: `Host.showInfo(message: string): void`.

- [x] **Step 1: Write the failing tests**
  - `open` on `style.css` calls `host.openFile('style.css')`; `open` on `project:app` calls `host.pickFile('Project files', [...])` with its highlighted files that exist.
  - `diff` on `project:app` sends `package.json` with its baseline and `exists: true`; `noDiff` files are left out.
  - `diff` with only an image: `showInfo('Zoomout has no earlier copy to compare.')`, then `openFile`.
  - Webview: extras appear in the file list; the project card and its details show no rename, `Ask AI` or tests.
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** `App` adds file extras to `fileNodes` and the project node to `graphNodes`; `MapCanvas` needs no change. READMEs: badges cover every file git doesn't ignore, and functions are listed for the supported languages.
- [ ] **Step 4: Run `npm test`, then build and check by hand** on `zoomout-demo` with one prompt that edits a style, a test and a config file.
- [x] **Step 5: Commit** `feat(vscode): open and diff every changed file from the map`

---

## Part C — First screen (branch `feat/first-screen`)

### Task 7: Folder map in core

**Files:**
- Create: `packages/core/src/map/folders.ts`, `packages/core/test/folders.test.ts`
- Modify: `packages/core/src/scan.ts`, `packages/core/src/limits.ts`, `packages/core/src/index.ts`

**Interfaces:**
- Produces:
  - `folderMap(index: StructureIndex, name: string): { map: CodeMap; assignment: FileAssignment }`
  - `probeSize(root: string, limit?: number): Promise<'ok' | 'none' | 'too-large'>`; `limit` defaults to `MAX_PREVIEW_FILES = 5000`. `'none'` means no code file that is not a test. Outside git, the walk also gives up as `'too-large'` after 100,000 entries.

- [x] **Step 1: Write the failing tests**
  - `packages/{core,plugin,vscode}/src/*.ts` → the app's children are `core`, `plugin`, `vscode`, described as `packages/core` and so on; opening `core` lists its files.
  - 9 folders → the 6 with the most files plus `Other folders` holding 3; 15 folders → no view has more than 7 boxes.
  - `a folder named app gets its own id`; `a/b` and `a-b` get different ids.
  - Files in `app/[id]/` and `(group)/` have the right box; root files belong to `app`; test files belong to none.
  - Every non-test file has exactly one box, and `unsorted` is `{}`.
  - The same index in a different file order gives the same map.
  - `probeSize`: only CSS → `'none'`; only tests → `'none'`; 3 files with limit 2 → `'too-large'`.
- [x] **Step 2: Run `npm test -w packages/core`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** Rank folders by file count, then name. Direct children of the app are `area`, deeper boxes `module`.
- [x] **Step 4: Bundle, then run `npm test`.** Expected: all pass.
- [x] **Step 5: Commit** `feat(core): draw a basic map from folders`

### Task 8: The controller shows it without writing anything

**Files:**
- Modify: `packages/vscode/src/{model,controller,protocol,vscodeHost,extension}.ts`
- Test: `packages/vscode/test/controller.test.ts`

**Interfaces:**
- Consumes: `folderMap`, `probeSize`.
- Produces:
  - `PanelState.preview: boolean`; `PanelState.status` gains `'no-folder' | 'unsupported' | 'too-large' | 'failed'`.
  - `WebviewMessage` gains `{ type: 'setup' } | { type: 'copyMapCommand' }`; `Host` gains `openSetup(): void` and `copyMapCommand(): Promise<void>`.
  - `Controller.openPanel(): Promise<void>`: builds the folder map when there are no saved boxes and no model yet; otherwise does nothing. `extension.ts` calls it when the panel opens.

- [x] **Step 1: Write the failing tests**
  - `openPanel` in a bare project: `ready`, `preview: true`, app view with boxes, no "needs regrouping" flags; after opening boxes, a file edit, `keep`, `rename`, `diff` and turn events, the project's files are identical and `.codemap` does not exist.
  - A new file in a new folder shows up as a new box.
  - `start` alone reads nothing: the status stays `empty`.
  - `keeps the folder map until the app box loads`: save `backend.json` alone → still `preview: true`; add `app.json` → `preview: false`, and the next AI turn is recorded.
  - `unsupported` and `too-large` states; `setup` and `copyMapCommand` reach the host in every state.
  - A failed read gives `failed`; `rebuild` tries again.
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** The preview keeps `log` and `store` `null`, so no write path is reachable. `openSetup` uses `vscode.env.openExternal` with `https://github.com/Hariom-Nagar211/Zoomout#install`.
- [x] **Step 4: Run `npm test -w packages/vscode`.** Expected: all pass.
- [x] **Step 5: Commit** `feat(vscode): show a folder map when there is no saved one`

### Task 9: The first screen itself

**Files:**
- Create: `packages/vscode/webview/Notice.tsx`, `packages/vscode/test/notice.test.ts`
- Modify: `packages/vscode/webview/{App,Card,Sidebar}.tsx`, `packages/vscode/webview/MapCanvas.tsx` (pass one `readOnly` prop), `packages/vscode/webview/styles.css`

**Interfaces:**
- Consumes: `PanelState.preview`, the new statuses and messages.

- [x] **Step 1: Write the failing tests**, rendering to static markup as `sidepanel.test.ts` does
  - Preview: the strip reads "Basic map, drawn from your folders. To name the parts and track AI changes:" with buttons `Set up the plugin` and `Copy /zoomout:map`; no `Keep`, turn picker, Turns tab or rename button.
  - Not a preview: no strip, and those controls are back.
  - `no-folder`: "Open a folder to see its map."
  - `unsupported`: "Zoomout reads TypeScript, JavaScript and Python today, and found none here." with a `Project page` button.
  - `too-large`: "This project is too large for the basic map. Set up the plugin to build a full one." with both setup buttons.
  - `failed`: "Zoomout could not read this project. Run “Zoomout: Rebuild Index” to try again."
- [x] **Step 2: Run `npm test -w packages/vscode`.** Expected: the new tests fail.
- [x] **Step 3: Implement.** The `Project page` button sends `setup`.
- [x] **Step 4: Run `npm test -w packages/vscode`.** Expected: all pass, including the check for network URLs in the built panel.
- [x] **Step 5: Commit** `feat(vscode): explain the basic map and how to go further`

### Task 10: Release 0.2.0

**Files:**
- Modify: `README.md`, `packages/vscode/README.md`, `packages/vscode/package.json`, `package-lock.json`

- [ ] **Step 1: Update the docs.** The panel shows a basic map before the plugin is installed, so the quick start can begin with the extension. Set the extension's version to `0.2.0`.
- [ ] **Step 2: Run `npm test`, then `npm run package -w packages/vscode`.** Expected: all pass, and `zoomout.vsix` is written.
- [ ] **Step 3: Check by hand with the packaged extension:** a project without a map (then build its map while the panel is open), `zoomout-demo`, and Zoomout itself. Try a light and a dark theme.
- [ ] **Step 4: Commit** `chore(vscode): release 0.2.0`. The owner uploads it to both stores.
