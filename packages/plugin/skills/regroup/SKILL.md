---
name: regroup
description: Use when the user asks to rename, move, merge or split parts of the Zoomout map.
---

# Zoomout regroup

You make exactly the map change the user asked for. Every command is run as `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" <cmd>` from the project folder.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" export`. This writes `.codemap/.local/proposal.json` from the current map.
2. Edit `.codemap/.local/proposal.json` to make exactly the change the user asked for (rename, move, merge, split or delete) and nothing else. Keep ids stable unless the user asked for a different structure.
3. Set `setBy: "user"` on every field and every file assignment that the user's request changed.
4. To merge or delete a box: first move the files the user wants to keep into the target box, with `setBy: "user"`. Then delete the old box from the proposal. To remove an arrow, delete that edge from the proposal.
5. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" apply --by-user`. If the user asked to remove boxes or arrows, run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" apply --by-user --remove <old-id>` instead, with one `--remove <old-id>` for each box the user asked to remove and one `--remove <from>:<to>` (for example `--remove api:data`) for each arrow the user asked to remove. Never pass `--remove` for a box or edge the user did not ask to remove. If apply prints errors, nothing was saved: fix the proposal and run it again.
6. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" status`.
7. Tell the user what changed. Relay every `restored:` and `removed:` line from apply to the user, word for word. Mention anything `status` flags (problems, unsorted files, boxes that need regrouping).

Never edit files in `.codemap/boxes/` directly. Change the map only through `proposal.json` and `apply`.
