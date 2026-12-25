# Keep one box: design

_Date: 2026-12-25. Status: approved by the owner. Points marked **[call]** were decided by the design author, not the owner._

## Why

`Keep` clears every highlight at once. Someone who has reviewed 2 of 8 changed boxes can't mark those two as done, so they either lose track of what is left or accept changes they never looked at. Zoomout exists to keep a person in control of what the AI changed, so reviewing should work one part at a time.

## Goals

- A `Keep` button next to `Show diff` for any changed box or file. It clears that part and everything inside it, including the dots for edits made outside the AI.
- A parent box stays lit until everything inside it is kept.
- The top button reads `Keep all (5 files)` and counts down as parts are kept.
- A kept part lights up again only when it changes again, and its diff then starts from what was kept.
- `Keep` for one part is offered only in "All turns", so nobody accepts a change that isn't on screen.

## Non-goals

- Undoing a Keep.
- Keeping part of a file.
- Showing what depends on a change.

## Anti-goals

- Hiding an AI change nobody has seen. When it is unclear whether a change was reviewed, it stays lit.

## Approaches

1. **Remove the kept files from the saved highlights** (picked). Badges, notes, counts and parents all follow from the highlights already, so they clear by themselves, and the saved file format does not change.
2. Keep every highlight and store a "reviewed" mark beside it. It would allow an undo, but every reader of the highlights would have to skip marked files, and the saved file would keep growing.
3. Mark whole boxes as reviewed. Dropped: a box says nothing about which changes were seen, so a later change inside it would be ambiguous.

## Rules

- **[call]** Every highlighted file lights one box: the one it is in now. Badges, `Show diff`, `Keep` and the count all go by that, so a file sorted into another box between turns can't be kept without its whole change being in the diff, or be counted without being lit. Deleted files, and tests, go by what the turns recorded.
- **[call]** A highlighted file that no longer exists shows as a ghost in its box, whoever deleted it, so it can always be found and kept.
- **[call]** A kept file is cleared from every turn, because its diff already spans all of them.
- **[call]** A green or red arrow clears with the file that imports or calls. If the turn left that file alone (the other end was deleted), it clears with the other end.
- A turn can end twice, and two AI sessions can run at once. Neither may bring back a kept file that has not changed since. This also applies to `Keep all`. When the other session ran a shell command, which could have changed any file, a kept file stays clear only if the highlights had shown everything that session could have done to it.
- A turn whose files are all kept leaves the turn list. When nothing is left, the saved copies used for diffs are deleted, as with `Keep all`.

## Left to the builder

Button order and styling, and names in the code.
