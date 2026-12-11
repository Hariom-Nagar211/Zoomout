---
name: map
description: Build or refresh the Zoomout map in .codemap/. Use for /zoomout:map, or when asked to build or refresh the codebase map.
argument-hint: "[refresh]"
---

# Zoomout map

You build the layered map of this codebase by writing a proposal and letting the CLI validate and save it. Every command is run as `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" <cmd>` from the project folder.

## 1. First build (no argument, or no map yet)

1. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" init`.
2. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" export`. This writes `.codemap/.local/proposal.json`.
3. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" summary` and read the code structure it prints.
4. Read at most about 15 key files: entry points, route files, configs, READMEs. Do not read the whole repo.
5. Read `.codemap/.local/proposal.json` (step 2 created it), then write the full map to it, following the grouping rules below.
6. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" apply`. If it prints errors, nothing was saved: fix the proposal and run `apply` again until it succeeds.
7. Tell the user the number of boxes saved and the coverage line from the output. Say the map is saved in `.codemap/boxes/` and that `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" status` checks it.

If `apply` reports that an existing box file is broken, tell the user which file it is and stop. Do not edit box files.

## 2. Proposal shape

`proposal.json` is `{ "boxes": [ ... ] }`. A first build starts empty, so use this shape. `parent` is another box's id (`null` for the app), and an `inferredEdges` `to` is another box's id.

```json
{
  "boxes": [
    {
      "id": "app",
      "parent": null,
      "kind": "app",
      "name": { "value": "Shop", "setBy": "ai" },
      "description": { "value": "An online store where people browse and buy products.", "setBy": "ai" },
      "files": [],
      "inferredEdges": []
    },
    {
      "id": "backend",
      "parent": "app",
      "kind": "area",
      "name": { "value": "Backend", "setBy": "ai" },
      "description": { "value": "Serves the API and keeps orders and products.", "setBy": "ai" },
      "files": [],
      "inferredEdges": []
    },
    {
      "id": "order-api",
      "parent": "backend",
      "kind": "module",
      "name": { "value": "Order API", "setBy": "ai" },
      "description": { "value": "Lets customers place and track orders.", "setBy": "ai" },
      "files": [{ "pattern": "backend/orders/**", "setBy": "ai" }],
      "inferredEdges": [{ "to": "database", "label": "Stores orders", "setBy": "ai" }]
    },
    {
      "id": "database",
      "parent": "backend",
      "kind": "module",
      "name": { "value": "Database", "setBy": "ai" },
      "description": { "value": "Holds the stored orders and products.", "setBy": "ai" },
      "files": [{ "pattern": "backend/db/**", "setBy": "ai" }],
      "inferredEdges": []
    }
  ]
}
```

## 3. Grouping rules

- One `app` box at the top. Its id must be exactly `app`, with `parent` `null`.
- 3 to 7 areas under it.
- Nest modules so that no box has more than 7 child boxes.
- A leaf module holds at most about 25 files.
- Prefer directory globs (`dir/**`). Use exact paths only for stragglers.
- Never assign test files.
- Put all database migrations in one module named "Database migrations".
- Ids are lowercase-kebab and stay stable across refreshes.
- Names are at most 3 words, in Title Case.
- A description is one plain sentence, at most 120 characters, saying what the part does for the product.
- Set `setBy: "ai"` on every field and file assignment you write.
- Use `inferredEdges` only for connections that parsing cannot see (database, queue, cache, external API). Labels are at most 3 words.

## 4. Refresh (argument `refresh`)

1. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" status`.
2. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" export`.
3. Edit `.codemap/.local/proposal.json`:
   - Rewrite the AI-set descriptions of the boxes that `status` lists as outdated.
   - Place unsorted files: extend an existing box's patterns, or add a module.
   - Split boxes that need regrouping into sub-modules.
4. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/zoomout.mjs" apply` and fix any errors it reports, as in the first build.

## 5. Never

- Never change a field whose `setBy` is `"user"`.
- Never move a file out of a box where it is assigned by `"user"`.
- Never rename a box the user named.
- Never edit files in `.codemap/boxes/` directly. Change the map only through `proposal.json` and `apply`.
