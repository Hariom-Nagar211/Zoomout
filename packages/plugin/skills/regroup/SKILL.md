---
name: regroup
description: Use when the user asks to rename, move, merge or split parts of the Zoomout map.
---

# Zoomout regroup

You make exactly the map change the user asked for. Every command is run as `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" <cmd>` from the project folder.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" export`. This writes `.codemap/.local/proposal.json` from the current map.
2. Edit `.codemap/.local/proposal.json` to make exactly the change the user asked for (rename, move, merge or split) and nothing else. Keep ids stable unless the user asked for a different structure.
3. Set `setBy: "user"` on every field and every file assignment that the user's request changed.
4. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" apply --by-user`. If it prints errors, nothing was saved: fix the proposal and run it again.
5. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" status`.
6. Tell the user what changed, and mention anything `status` flags (problems, unsorted files, boxes that need regrouping).

Never edit files in `.codemap/boxes/` directly. Change the map only through `proposal.json` and `apply`.
