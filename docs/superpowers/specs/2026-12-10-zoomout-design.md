# Zoomout — design

_Working name. Date: 2026-12-10. Status: approved in conversation; builder-check questions settled (calls marked **[call]** were made by the design author, not the product owner — check them)._

## 1. Intent

Developers who work with the AI coding assistant in VS Code today look at code files: they prompt AI, AI edits, they read the edits, they prompt again. Understanding a codebase, and understanding what AI just changed in it, means reading text.

Zoomout makes a **live, layered map of the codebase** the thing developers look at instead. The loop becomes:

1. Look at the map and understand the app.
2. Ask AI for a change (in the normal AI coding assistant panel).
3. See on the map what AI changed.
4. Keep it, or ask AI again.

The map starts as one box for the whole app, opens into 3–7 big areas (e.g. Frontend, Backend), and each box opens into its own smaller map. It is never shown all at once and never cluttered.

## 2. Who it's for

- **v1 users:** developers who already use the AI coding assistant (in the VS Code extension).
- **Rollout:** the author's own team first, on their real repo; open source once it works. Monetisation is decided later.
- **Later:** less technical people (founders, PMs, juniors). The plain-language layers make this possible, but v1 is tuned for developers: real names, accuracy, code one click away.

## 3. Goals, non-goals, anti-goals

**Goals**
- A developer can understand an unfamiliar area of the repo from the map, without opening files.
- After an AI turn, a developer can tell from the map which parts changed, and whether anything was touched that shouldn't have been.
- All AI work runs on the user's own AI subscription, inside their own AI coding assistant session. The project ships no API key and runs no backend.

**Non-goals for v1**
- AI reading the map (MCP server) — planned for later.
- Drag-and-drop regrouping in the map.
- Labelling changes by AI session.
- Supporting AI tools other than the AI coding assistant.
- Monorepos and repos far beyond ~2,000 source files.
- Its own undo system.
- Languages other than TypeScript/JavaScript and Python.

**Anti-goals (failure even if it "works")**
- A cluttered map. If a view needs more than ~7 boxes, it has failed.
- A map that drifts from the real code. Once developers catch it lying, they stop trusting it.
- Guessed information shown as if it were exact.
- Noticeably slowing down or adding usage cost to every AI turn by default.
- Calling AI in the background with the user's subscription login from outside the AI coding assistant (see Constraints).

## 4. Constraints

- **Subscription terms.** The vendor's Agent SDK docs state: "Unless previously approved, [the vendor] does not allow third party developers to offer [vendor] login or rate limits for their products." Therefore the VS Code extension **never calls AI itself** (no background the assistant CLI in headless mode). All AI work happens in the user's own AI coding assistant session through the plugin (the user runs `/map`, or a hook in their session asks AI to continue). **Before open-sourcing, confirm with the vendor** that this plugin + extension shape is fine.
- **Two separate pieces.** An AI coding assistant plugin cannot draw VS Code UI, and a VS Code extension is not an AI coding assistant plugin. They are built and installed separately and talk through the filesystem.
- **Hooks run in the VS Code extension too.** The AI coding assistant fires the same hook events in the terminal and IDE extensions, and plugins install from the extension (`/plugins`). Source: https://code.ai.com/docs/en/hooks.md
- **Hook payloads** (verify exact field names against the docs before building; read via a summarised fetch):
  - All events: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `prompt_id`.
  - PostToolUse: `tool_name`, `tool_input` (Write: `file_path`, `content`; Edit: `file_path`, `old_string`, `new_string`, `replace_all`), `tool_response`. MultiEdit schema not verified.
  - Stop: fires when AI finishes responding; includes `last_assistant_message` and `stop_hook_active`.
  - UserPromptSubmit: fires when a prompt is sent.
- **AI's own checkpoints can't be driven by plugins.** The AI coding assistant checkpoints each prompt and VS Code has "Rewind code to here", but there is no API or hook for rewind. Bash-made changes aren't tracked by it.
- **Plugin structure:** the plugin manifest (`plugin.json`), `skills/<name>/SKILL.md`, `hooks/hooks.json`, `agents/`, optional `.mcp.json`. Skills appear as `/<plugin>:<name>`. Source: https://code.ai.com/docs/en/plugins/components.md

## 5. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. The AI coding assistant plugin + separate VS Code extension** (chosen) | Plugin does all AI work in the user's session and reports edits via hooks; extension only draws. Two things to install, but respects the subscription terms and gives exact per-edit attribution. | **Chosen** |
| B. VS Code extension alone, calling the assistant CLI in headless mode in the background | One install, fully automatic. But it's close to the restricted case in the vendor's terms, and it can't attribute edits to AI precisely. | Rejected |
| C. Plugin alone, map shown in a browser page | No VS Code extension to build. But the map would leave the editor, where the user wants it. | Rejected |

## 6. Design

### 6.1 Pieces

- **The AI coding assistant plugin** (`zoomout`)
  - `/zoomout:map` — builds the map for the first time.
  - `/zoomout:map refresh` — rewrites descriptions of boxes marked outdated and regroups new files.
  - Regrouping by request: the user can ask AI in normal chat ("move the email files into Notifications"). A skill tells AI how to edit `.codemap/` correctly.
  - Hooks:
    - UserPromptSubmit — records the start of a turn (prompt text, turn number).
    - PostToolUse — records each file AI edited or wrote.
    - Stop — records the end of the turn, including `last_assistant_message`.
    - (Optional, off by default) Stop — asks AI to continue briefly and rewrite descriptions of changed boxes. Must check `stop_hook_active` to avoid looping.
- **VS Code extension**
  - Opens the map as a tab in the editor area (the middle), with AI's panel staying on the right.
  - Watches the repo for file changes (from AI, hand edits, git pulls, other tools).
  - Parses source with tree-sitter (TS/JS and Python).
  - Reads hook events and the committed `.codemap/`.
  - Renders the map with React Flow and an automatic layout (ELK), keeping box positions stable between updates.
  - Never calls AI.

**Plugin → extension communication:** hooks append events (JSON lines) to a local, uncommitted file (e.g. `.codemap/.local/events.jsonl`, gitignored). The extension watches that file. _Exact format is the builder's call._

### 6.2 The map

**Layers:**
1. **App:** one box, with a plain description.
2. **Areas:** e.g. Frontend, Backend, Jobs. Grouped by AI.
3. **Modules:** groupings inside an area, nestable. Grouped by AI.
4. **Files:** parsed.
5. **Functions and classes:** parsed. Clicking one opens the code in the editor.

**The ~7 rule:** no single view shows more than about 7 boxes. When there are more, AI adds a grouping layer.

**[call] Where the rule applies:** only to the layers AI groups (App, Areas, Modules). It does **not** force grouping down to ≤7 files.
- A leaf module may hold up to ~25 files. Inside it, files show as a compact list of small boxes, not a full graph.
- A file's functions/classes show as a list, with "+N more" past ~15.
- A module may hold both sub-modules and loose files.
- If a module grows past its limits between refreshes, it shows an "needs regrouping" marker; `/zoomout:map refresh` splits it.
- Why: grouping 2,000 files into ≤7-file leaves means 300+ AI-written modules — too slow and costly for the first build, and too many committed files.

**Who decides groupings:** AI suggests them on `/map`. Users can rename a box inline in the map, and regroup by asking AI. User edits are recorded and **must survive every refresh**: AI never undoes a grouping or name a person set.

**[call] How that's enforced:** every box file records, per field, who set it (`set_by: user | ai`) for the name, the description, and each file assignment.
- An inline rename sets `name` to `user`. Refresh may still rewrite the description unless the description is also user-set.
- Regrouping done in chat on the user's explicit request is recorded as `user`. The skill tells AI to mark it so.
- AI may add sub-modules **inside** a user-made group when it grows, but may never move user-assigned files out of it or rename it.
- A user-made group whose files are all deleted stays, shown empty with a "remove this box?" action.
- A script shipped in the plugin (`bin/`) checks after every refresh that no `user` field changed, and restores any that did.

**Box contents:** name, one-line description, and the files it covers (as explicit paths and/or globs, so new files can be placed).

**Arrows:**
- Imports, aggregated from file level up to whatever layer is shown.
- Calls, detected by the parser where reliable (e.g. a `fetch('/api/x')` matched to the route that serves `/api/x`).
- Connections AI infers where parsing can't see them (e.g. backend → database, job → queue).
- Every arrow is marked **exact** (parsed) or **AI's guess**, and the two look visibly different.

**Click to prompt:** clicking a box gives an action that pre-fills the AI prompt with that box's name and file list, so the user can say "add rate limiting here".

**[call] Feasibility:** it is not confirmed that the AI coding assistant VS Code extension accepts text from another extension. Build plan starts with a short spike to check. Fallback: copy the box's name and file list (as @-mentions) to the clipboard and focus the AI panel. v1 targets the AI coding assistant VS Code panel; the terminal CLI inside VS Code also works (hooks are identical) but always uses the clipboard fallback.

**Empty state:** if no map exists, the tab says: "Run `/zoomout:map` in AI to build it."

### 6.3 What's committed (`.codemap/`)

- **Committed:** only what AI and people wrote — areas, modules, names, descriptions, file assignments, user edits, and AI-inferred arrows. Stored as **one small file per box**, so teammates rarely conflict.
- **Not committed:** parsed layers (files, functions, imports, parsed calls), rebuilt locally by the extension; hook events; turn history. All under a gitignored `.codemap/.local/`.

### 6.4 Seeing a change

After an AI turn:
- Changed boxes get badges: **+** new, **~** changed, **−** removed.
- New arrows and removed arrows are drawn in distinct styles (e.g. dashed green / dashed red).
- Each changed box gets a **one-line "what changed" note**. **[call]** The note is built mechanically from the parsed before/after comparison (e.g. "added `rateLimit()`, changed `handler()`, new import from Auth"). It costs nothing and is always exact. AI's end-of-turn message (from the Stop hook) is shown **once, on the turn**, not split across boxes — splitting free text onto boxes would be guessing. No per-turn instruction is added to AI's prompts.
- **Parent boxes show counts** ("3 changes inside"), so a change can be spotted from the top and followed down.
- Clicking a changed box opens a diff of just its files.

**Across turns:**
- Highlights **add up** until the user presses Keep, each labelled with its turn number.
- A **turn list** shows turn number, prompt text, and how many boxes changed. Clicking a turn shows only that turn's changes.

**Keep / Undo:**
- **Keep** clears all highlights ("I've reviewed this").
- There is **no Undo in the map.** Users undo with AI's own rewind ("Rewind code to here"). Because the map follows the code on disk, it updates itself.

**Edits not made by AI:** hand edits, git pulls, and other AI tools update the map too (parsed layers instantly). A file is "by AI" only if a PostToolUse event names it in that turn.

**[call] How they're shown, so they never bury AI's changes:**
- **Only AI turns create highlights and turn-list entries.**
- Hand edits and other tools' edits put a small, quiet "edited outside AI" dot on the box, cleared by Keep. No badges, no notes, no turn entry.
- **Git operations** (pull, branch switch, rebase, merge, checkout) are detected from changes to `.git/HEAD` / refs and update the map **silently**. A branch switch also reloads the committed `.codemap/` from the new branch. Highlights from before the switch are cleared.
- Formatters run by the user count as hand edits. Changes made during an AI turn through a Bash tool call count as AI's (see Risks).

### 6.5 Keeping descriptions fresh

- **Default:** descriptions are rewritten only on `/zoomout:map refresh`. Boxes whose code changed significantly show an **"outdated description"** marker until then. _What counts as "significant" is the builder's call._
- **Option:** a setting turns on rewriting after every turn via the Stop hook.
- New files not covered by any box: placed by matching the box's globs if possible, otherwise shown under "Unsorted" in the nearest area until the next refresh.

### 6.6 First build (`/zoomout:map`)

- Target: repos up to ~2,000 source files on a normal subscription.
- AI groups from the parsed file tree and import graph, and reads only key files (entry points, routes, configs, READMEs), not every file.
- The parser part is run locally first so AI gets a compact summary rather than raw code. _How the plugin gets that summary (a script in the plugin's `bin/`, or from the extension's local output) is the builder's call._

### 6.7 Privacy

Everything stays on the user's machine and in their repo. No telemetry, no backend, no accounts.

## 7. Success test for v1

**Test repo (facts, checked 2026-12-10):** the team's repo is a single repo (not a monorepo) with:
- **Frontend:** Next.js (App Router) + React + TanStack Query, ~680 TS/JS source files (`app/`, `components/`, `lib/`) plus ~470 test files. Uses shadcn-style components, so expect a tsconfig `@/` path alias.
- **Backend:** FastAPI + SQLAlchemy + Alembic, ~390 Python source files (`routers/`, `services/`, `core/`, …) plus ~550 test files and ~100 migrations.
- About 1,070 non-test source files: inside the ~2,000-file target.

**What v1 therefore needs:**
- Import resolution for tsconfig `paths` aliases and Python package imports.
- Call detection for **Next.js / TanStack Query `fetch` calls → FastAPI `APIRouter` routes**. Other frameworks come later.
- **[call] Tests:** test files are not grouped into their own boxes. Each box shows a small "N tests" count, linked to the tests that import its files. Migrations are grouped as one "Database migrations" module.

On that repo, using **3 real tasks from the team's backlog**:
1. A teammate who has never worked in a given area opens the map and understands that area in **under 5 minutes** without opening a file.
2. They ask AI for the change.
3. From the map alone, they say which parts changed and whether anything was touched that shouldn't have been.
4. Their answer matches the actual diff.

## 8. Risks

- **Terms:** subscription-use clearance from the vendor, before open-sourcing.
- **Grouping quality:** if AI's top-level grouping doesn't match how the team thinks, trust drops fast. Mitigated by user edits that persist.
- **Hook field names** were read via a summarised fetch and must be verified against the docs before building.
- **Bash-made edits:** files AI changes through shell commands won't appear in PostToolUse Edit/Write events. They'll still show on the map via the file watcher, but marked "not by AI." Consider also treating changes during an AI turn, from a Bash tool call, as AI's.

## 9. Left to the builder

- Event file format and location details.
- Exact file format of `.codemap/` box files.
- Layout tuning and visual design of badges, arrows and notes.
- How "significant change" triggers the outdated marker.
- How the plugin obtains the parsed summary for `/zoomout:map`.
- Repo structure (one repo with both pieces is suggested).
