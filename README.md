# Zoomout

Zoomout is a live, layered map of your codebase: an app, its areas, and the modules inside them.
It records what each AI turn changed, so you can see which parts of the map moved. The map is saved as plain files in `.codemap/boxes/`, and a VS Code panel lets you browse it (see below).

## VS Code panel

Build and install the extension from the repo root:

```
npm run package -w packages/vscode
code --install-extension packages/vscode/zoomout.vsix
```

Open it with the command `Zoomout: Open Map`. In the panel:

- Badges (`+`, `~`, `-`) mark boxes that were added, changed or removed by the selected AI turn.
- A dot marks a box with changes made outside the AI (hover it for `Edited outside AI`).
- `Keep` accepts the current changes and clears the highlights.
- The turn list shows each AI turn; pick one to see only what it changed.
- `Ask AI` copies a prompt about the selected box to your clipboard, ready to paste into the AI chat.

The extension never calls the AI, and it writes only inside `.codemap/`.

To make `Ask AI` also focus the AI's chat input, open Keyboard Shortcuts, find the AI extension's "Focus Input" command, right-click it, choose `Copy Command ID`, and paste that into the `zoomout.assistantFocusCommand` setting.

## Requirements

- Node 20 or newer.
- An AI coding assistant that supports plugins, hooks and skills.

## Install

**In the terminal**, inside the assistant, run:

```
/plugin marketplace add Hariom-Nagar211/Zoomout
```

Then install the plugin:

```
/plugin install zoomout@zoomout
```

**In VS Code**, `/plugin` is not available in the assistant's chat panel. Type `/plugins` instead to open the plugin manager, add `Hariom-Nagar211/Zoomout` on its Marketplaces tab, then install `zoomout`.

The terminal and VS Code read the same settings, so a plugin installed in one also works in the other. Start a new chat after installing. The map skills then show up as `/zoomout:map` and `/zoomout:regroup`.

## First use

Open your project and run `/zoomout:map`. The assistant reads the code structure, proposes the grouping, and saves the map in `.codemap/`. Run `/zoomout:map refresh` later to update descriptions and place new files.

## Regrouping in chat

Ask in plain words, for example "rename Billing to Payments" or "move the auth helpers into the Accounts area". The assistant makes exactly that change through `/zoomout:regroup`. Anything you change is marked as yours and is never overwritten by later refreshes.

## Settings

`.codemap/settings.json` holds team settings. `refreshDescriptionsAfterTurn` (default `false`): when `true`, the assistant is asked, when a turn finishes, to refresh the descriptions of the boxes whose files it edited, plus any box that became outdated during a turn that ran shell commands (each such box is named once until it is refreshed).

## What to commit

Commit `.codemap/` so the whole team shares the map. `.codemap/.local/` holds per-machine files (recorded turns, proposals) and stays ignored; `init` creates the ignore rule for you.
