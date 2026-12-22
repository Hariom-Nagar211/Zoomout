# Pre-launch fixes: empty turns, invisible changes, first screen — design

_Date: 2026-12-22. Status: approved by the owner. Points marked **[call]** were decided by the design author, not the owner._

## 1. Intent

Zoomout promises to show what the AI changed. Three things break that promise for a new user, and they should be fixed before the launch on 2027-01-05:

1. **Empty turns pile up.** A turn that changed nothing still gets a row in the turn list and counts in `Keep (N)`.
2. **Some changes are invisible.** Only TypeScript, JavaScript and Python files outside the tests light up. Edits to CSS, SQL, config and `package.json` are never recorded. Edits to test files are recorded but never drawn, so an AI could weaken a test and the map would show nothing.
3. **The first screen is a dead end.** Without a map, the panel shows one line of text telling the person to run a command from a plugin they may not have.

**Goals**
- Every file the AI adds, edits or deletes in a turn shows up on the map, unless git ignores it.
- A person who installs only the panel sees a useful map of their own project the first time they open it.
- The turn list and the `Keep` count hold only turns that changed something.

**Non-goals**
- New languages. A Go file will light up when it changes, but Go code is not parsed.
- Tracking AI changes before a map has been built.
- Showing docs and config on the map when they haven't changed.

**Anti-goals**
- Writing anything into a project that has no `.codemap/`.
- Making an existing map look different when nothing has changed.

## 2. Approaches considered

**First screen**

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Folder map in memory** | Instant map, nothing written; tracking starts only after the AI builds the real map | **Chosen** |
| B. Save the folder map to `.codemap/` | Turns can be tracked sooner, but it adds files to a project without asking | Rejected |
| C. Better setup text only | Least work, but still no map | Rejected |

**Invisible changes**

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Show other files only when they change** | Maps stay calm; needs a second, lighter record of files | **Chosen** |
| B. Put every file on the map | Simpler idea, but existing maps fill up with unsorted docs and config | Rejected |

**Empty turns:** only one sensible way, which is not to record them.

## 3. Empty turns

- When a turn ends with no changed files, no record is saved (`TurnLog.finish`).
- A turn can end twice. If the second end finds no changes left, the earlier record is removed.
- Saved records with no files are dropped when highlights load (`loadHighlights`).
- If the selected turn no longer exists, the panel goes back to "All turns".

This part must not be released without part 4. On its own, it would hide a CSS-only turn completely.

## 4. Invisible changes

### 4.1 What is recorded

- **Other files** are the files git tracks or would track (or, outside git, files not ignored by `.gitignore`) that the code index does not hold. This includes source files over 1 MB. `node_modules`, `.git` and `.codemap` stay excluded.
- They live beside the code index in the panel's snapshot, never inside it. File counts, coverage, "outdated" markers, `/zoomout:map` and the saved map format do not change.
- For each one the panel keeps a content hash, plus its text for diffs. It keeps no text for binary files or files over 1 MB. **[call]** Total text held is capped at 50 MB; past that, files still light up but have no diff. Files over 1 MB are compared by size and modified time instead of a hash.
- The file watcher passes on every file outside the excluded folders. **[call]** Paths and folders that git ignores are remembered and skipped until a `.gitignore` changes, so build output does not cause repeated git calls. When it does change, files that become ignored leave the map without counting as deleted, and files that stop being ignored join it without counting as added.
- Who made a change is decided exactly as for code: by the turn's recorded edits and shell commands. **[call]** Edits the person makes to these files get the usual quiet dot.

### 4.2 Where a change appears

Each changed file belongs to one place:

- **Test files:** the box holding most of the files the test imported before the change, so removing its imports can't hide it. A new test goes by its imports now. Ties go to the box closest by folder, then by id. **[call]** One box, even if the test touches several, so one edit does not light up half the map. A test that imports nothing on the map follows the next rule.
- **Other files:** the box whose patterns match the path, ranked as for code. If none match, the area sharing the most leading folders. If none share any, or several share equally many, the app. **[call]** Picking one of several would show a guess as a fact.

A file placed on an area or the app by folder, rather than by a pattern, appears in a **"Project files"** box in that view. The box exists only while it has highlighted changes, and is separate from "Unsorted".

Imports to or from tests never draw arrows or add "new import" notes, as today.

### 4.3 How it looks

- **Badge:** `+` and `-` on a box still describe its code: all of its code files are new, or all are gone. Any other mix is `~`. "Project files" shows `+` or `-` when every change in it is an addition or a removal.
- **Note:** other files read as "edited `styles.css`", "new file `schema.sql`" or "deleted `old.css`".
- **[call] Tests always get a mention.** The test part comes last and is never cut by the three-item limit: "added `refund()`, +4 more; test changed: `refund.test.ts`". With several tests it reads "3 tests changed".
- **Inside a box:** changed tests and other files are listed with its code files while highlighted, and disappear after `Keep`. Opening an other file opens it in the editor, because it has no functions to list.
- **"Project files" box:** `Show diff` works as usual. Opening it shows a list of its changed files to pick from. `Ask AI` and `Show tests` are hidden.
- **Files with no saved text:** they are left out of the combined diff. If nothing else is left to show, the panel says there is no earlier copy to compare and opens the file, if it still exists.

Highlights saved by 0.1.0 have no file kind; they are read as code files.

## 5. First screen

### 5.1 When it appears

When the panel opens in a folder without `.codemap/boxes`, Zoomout reads the code and shows a folder map. It does this on opening the panel, not at startup, so projects that don't use Zoomout pay nothing.

```
Basic map, drawn from your folders. To name the parts and track
AI changes:   [Set up the plugin]   [Copy /zoomout:map]
```

- **Set up the plugin** opens the README's install section in the browser. The panel itself still makes no network requests.
- **Copy /zoomout:map** copies the command and says to paste it into the AI chat.

### 5.2 How the folder map is built

A pure function in core turns the code index into a map plus its file assignment. It assigns files directly instead of through patterns, because folder names such as `[id]` and `(group)` are special characters in patterns.

- The app box takes the project folder's name. Each folder containing code becomes a box, labelled with the folder's name and described by its path.
- A folder holding only one subfolder and no code files takes on that subfolder's contents, so nobody clicks through empty levels.
- At most 7 boxes per view: the 6 folders with the most files, then "Other folders" holding the rest, split again the same way if needed.
- Files directly in a folder are listed in that folder's view.
- Arrows are the real imports and matched HTTP calls.

### 5.3 What works on it

- **Works:** moving around, opening files, `Show tests`, `Ask AI`. The map follows code edits as they happen.
- **Hidden:** rename, `Keep`, turns, change badges and dots, "needs regrouping".
- **Nothing is written to the project**, including highlights and diff copies.

As soon as the AI saves a map whose app box loads, the panel switches to it and starts tracking. The reverse holds too: when the saved map goes away (deleted, or not on this branch), the panel goes back to the folder map and stops recording, so nothing is written there. While the app box is there but can't be read, the last map stays, with a note about the broken file.

Ignored files stay out in every kind of folder: git answers inside a repo, also when only part of it is open, and elsewhere each folder's own `.gitignore` counts.

### 5.4 When there is no map to draw

| Situation | Message |
|---|---|
| No folder open | "Open a folder to see its map." |
| No TypeScript, JavaScript or Python | Says which languages are supported, with a link to the project page |
| **[call]** More than 5,000 code files | Says the project is too large for the basic map, with the same two setup buttons; the file listing stops at the limit |
| Reading failed | Says so, and points to `Zoomout: Rebuild Index` to try again |

## 6. Delivery

Three pull requests, in this order: empty turns, invisible changes, first screen. They go out together as extension 0.2.0, which the owner publishes. Both READMEs are updated to match.

- Core changes need the plugin's bundle rebuilt.
- Keep edits to `MapCanvas.tsx` small: an outside contributor is working there on issue #18.

**Tests**
- Empty turns: not saved, dropped on load, a second end clears the first, a vanished selection resets.
- Invisible changes, through the real model and turn log: a CSS file, `package.json`, a test, an image, a deleted SQL file and an ignored file. Also: counts and "outdated" markers stay the same when nothing has changed.
- Folder map: single-folder chains, more than 7 folders, `[id]` folders, files at the root, no supported code.
- First screen: opening it leaves the project's files untouched, and a newly saved map replaces it.
- By hand: a project without a map, the demo app, and Zoomout itself.

## 7. Left to the builder

Type and function names, the look of the setup strip and "Project files" box, exact message wording, and how the text cap is counted.
