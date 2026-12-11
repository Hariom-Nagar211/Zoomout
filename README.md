# Zoomout

Zoomout is a live, layered map of your codebase: an app, its areas, and the modules inside them.
It records what each AI turn changed, so you can see which parts of the map moved. A VS Code panel to browse the map is planned (upcoming); today the map is saved as plain files in `.codemap/boxes/`.

## Requirements

- Node 20 or newer.
- An AI coding assistant that supports plugins, hooks and skills.

## Install

In the assistant, run:

```
/plugin marketplace add Hariom-Nagar211/Zoomout
```

Then install the plugin:

```
/plugin install zoomout@zoomout
```

## First use

Open your project and run `/zoomout:map`. The assistant reads the code structure, proposes the grouping, and saves the map in `.codemap/`. Run `/zoomout:map refresh` later to update descriptions and place new files.

## Regrouping in chat

Ask in plain words, for example "rename Billing to Payments" or "move the auth helpers into the Accounts area". The assistant makes exactly that change through `/zoomout:regroup`. Anything you change is marked as yours and is never overwritten by later refreshes.

## Settings

`.codemap/settings.json` holds team settings. `refreshDescriptionsAfterTurn` (default `false`): when `true`, the assistant is asked, when a turn finishes, to refresh the descriptions of the boxes whose files it edited, plus any box that became outdated during a turn that ran shell commands (each such box is named once until it is refreshed).

## What to commit

Commit `.codemap/` so the whole team shares the map. `.codemap/.local/` holds per-machine files (recorded turns, proposals) and stays ignored; `init` creates the ignore rule for you.
