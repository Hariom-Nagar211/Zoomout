# Keep One Box Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person can mark one changed box or file as reviewed, and see how many files are left.

**Architecture:** `TurnLog.keep` takes a filter and removes the matching files from the highlights. The controller builds that filter from `nodeFor`, the function that already decides which box a file lights, and `Show diff` switches to it too. The webview gets one more button and a file count.

**Tech Stack:** TypeScript (strict), vitest, React. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-25-keep-one-box-design.md`

## Global Constraints

- No AI vendor or product names in tracked files or commit messages; no attribution lines.
- Only `packages/vscode` changes; core and the plugin bundle stay as they are. Leave `MapCanvas.tsx` alone (issue #18).
- The format of `.codemap/.local/turns.json` does not change.
- Write nothing in a project without `.codemap/`.

## Review Focus

1. **The AI's turn ends a second time after a box was kept.** The box stays clear. → Task 1, `a second turn-end does not bring back a kept file`.
2. **The AI edits a file while the person keeps an earlier change to it.** The new change must still light up. → Task 1, `keeping during a turn does not hide what that turn changes`.
3. **Two sessions run at once.** A file kept from one does not come back as an outside edit when the other ends. → Task 1, `a kept file does not come back as an outside edit when another session ends`.
4. **The map was regrouped after the turn.** Diff and Keep both act on the box that is lit. → Task 2, `diff and keep follow a regrouped file`.
5. **A removed file.** Its ghost can be kept. → Task 2, `keeps a removed file`; Task 3, `offers Keep on a removed file`.

---

### Task 1: Keep some files in the turn log

**Files:** modify `packages/vscode/src/turns.ts`, `packages/vscode/src/model.ts` (export `hashOf`), `packages/vscode/src/controller.ts` (`clearHighlights` passes the snapshot); test `packages/vscode/test/turns.test.ts`.

**Interfaces:**
- Produces: `TurnLog.keep(snap: Snapshot, picked?: (path: string) => boolean): void` (by path since the review, when each file got one box); without `picked`, everything is kept.

- [x] **Step 1: Write failing tests** in a new `describe('TurnLog.keep')`:
  - `keeps one file and leaves the rest`: a turn changes `ITEMS` and `API` (`frontend/lib/api.ts`), and `USERS` is edited by hand; keeping `ITEMS` leaves `[API]` in the turn and `USERS` outside; keeping `API` empties `turns`; `outside` still holds `USERS`.
  - `clears a file from every turn`: `ITEMS` changes in turns 1 and 2; one keep empties `turns`.
  - `an arrow clears with the file that imports`: `ITEMS` gains `from backend.routers import users`; keeping `USERS` leaves the added edge, keeping `ITEMS` removes it.
  - `a second turn-end does not bring back a kept file`, and for a third end after a new edit: one record, whose `baseline` is `sha` of the kept text.
  - `keeping during a turn does not hide what that turn changes`.
  - `a kept file does not come back as an outside edit when another session ends`.
- [x] **Step 2: Run** `npx vitest run test/turns.test.ts` in `packages/vscode`; expect the new tests to fail.
- [x] **Step 3: Implement.**
  - A path is kept when any turn's entry or outside entry for it is picked; it is removed from every turn and from `outside`.
  - An edge goes when its file goes: `from` if the turn changed `from`, else `to`.
  - For a session whose turn has ended, move the kept paths of its `before` snapshot (files, contents, others, edges from them, assignment) to `snap`, so a later end compares against what was kept.
  - For a turn still running, remember the kept content hash. On finish, a change that is not that turn's own and still has this hash is skipped. The turn's own changes are always recorded.
- [x] **Step 4: Run** the same file; expect a pass. **Step 5: Commit** `feat(vscode): let the turn log keep some files and leave the rest`.

### Task 2: Keep and count in the controller

**Files:** modify `packages/vscode/src/protocol.ts`, `controller.ts`, `decorate.ts`, `extension.ts`; test `packages/vscode/test/controller.test.ts`, plus the fixtures that name `outsideCount`.

**Interfaces:**
- Consumes: `TurnLog.keep` from Task 1.
- Produces: `WebviewMessage` `{ type: 'keep'; id?: string }`; `PanelState.filesLeft: number` replaces `outsideCount`; `nodeFor(view: { boxId: string }, ...)`.

- [x] **Step 1: Write failing tests** in a new `describe('keeping one box')`:
  - `clears the box and its dots, and its parent once nothing is left inside`
  - `counts each file once`: a file changed by the AI and another by hand give `filesLeft` 2.
  - `deletes the saved copies when the last file is kept`
  - `does nothing while one turn is selected`
  - `keeps a removed file`, `keeps Project files`
  - `diff and keep follow a regrouped file`: after the turn, `api`'s parent becomes `frontend`; from the app view, `diff` and `keep` on `frontend` cover `ITEMS`, and `backend` gives an empty diff.
- [x] **Step 2: Run** `npx vitest run test/controller.test.ts`; expect failures.
- [x] **Step 3: Implement.** Without `id`, behave as today. With `id`, return unless the filter is `'all'`; when no turn and no outside file is left, use `clearHighlights`. `diff` picks files with the same `nodeFor` test.
- [x] **Step 4: Run**; expect a pass. **Step 5: Commit** `feat(vscode): keep one box at a time`.

### Task 3: The buttons and the docs

**Files:** modify `packages/vscode/webview/App.tsx`, `Sidebar.tsx`, `README.md`, `packages/vscode/README.md`; test `packages/vscode/test/sidepanel.test.ts`.

- [x] **Step 1: Write failing tests:** `offers Keep for a changed box, and for one only edited by hand`; `offers Keep on a removed file`; `offers no Keep for an unchanged box or while one turn is selected`; `counts the files left on Keep all` (`Keep all (1 file)`, `Keep all (5 files)`, and a disabled `Keep all` at 0).
- [x] **Step 2: Run** `npx vitest run test/sidepanel.test.ts`; expect failures.
- [x] **Step 3: Implement**, posting `{ type: 'keep', id: node.id }`, and update the `Keep` lines in both READMEs.
- [x] **Step 4: Run** every suite and the type-checks; expect a pass. **Step 5: Commit** `feat(vscode): add a Keep button to each changed box`.
