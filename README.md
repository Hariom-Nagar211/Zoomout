# Zoomout

[![VS Code Marketplace](https://img.shields.io/badge/VS_Code_Marketplace-install-007ACC)](https://marketplace.visualstudio.com/items?itemName=hariom-nagar.zoomout)
[![Open VSX](https://img.shields.io/open-vsx/v/hariom-nagar/zoomout?label=Open%20VSX)](https://open-vsx.org/extension/hariom-nagar/zoomout)
[![CI](https://github.com/Hariom-Nagar211/Zoomout/actions/workflows/ci.yml/badge.svg)](https://github.com/Hariom-Nagar211/Zoomout/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/Hariom-Nagar211/Zoomout)](LICENSE)

**See what your AI coding agent changed, on a live map of your codebase.**

![Zoomout demo: after an AI turn, badges light up every part of the map it changed](docs/media/demo.gif)

AI agents now write code faster than anyone can read it. Writing code is no longer the hard part. Understanding the code, and staying in control of it, is what matters now.

Without that, AI coding creates a kind of blindness. One turn can touch a dozen files, and a diff tells you which lines changed, not which parts of your app moved. Turn by turn, you lose sight of your own codebase: you approve changes you never really understood, and you no longer steer where the code is going.

The age of reading code file by file and line by line is ending. When an AI writes the lines, what you need to see is the shape: the parts of your app, how they connect, and what just moved. You work from a graph of your code, and you steer from it.

Zoomout gives you that graph. It keeps a layered map of your code: the app, its areas, the modules inside them, their files and functions. After every AI turn it marks what changed:

- **Badges** (`+` added, `~` changed, `-` removed) with the turn number, on every box up the tree, so you can spot a change from the top and follow it down.
- **A short note** on each changed box, such as "added `refund()`, new import from Billing". Changed TypeScript, JavaScript and Python tests are always named or counted, so a weakened test is easy to spot.
- **Every file, not only code:** styles, SQL, config and tests light up the box they belong to. Files that belong to no box, such as `package.json`, appear in a "Project files" box while they have changes.
- **Ghosts** for removed files and boxes, and green or red arrows for links the turn added or cut.
- **A quiet dot** for edits you made yourself, so they never get mixed up with the AI's.
- **Show diff** for any box, against the copy saved before the turn.
- **Keep** each box or file as you review it, and its highlight clears. **Keep all** counts the files you still have to look at.

You steer from the map, too. `Ask AI` on any box hands your assistant a prompt about that part of the code. The AI writes the box names and descriptions; you can rename, move or merge anything in plain words, and your changes are never overwritten. The map lives in plain files in `.codemap/`, so a team can commit and share it.

## Quick start

1. **Install the plugin** in your AI coding assistant (see [Install](#install)).
2. **Build the map:** open your project and run `/zoomout:map`.
3. **Install the VS Code panel** from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=hariom-nagar.zoomout) and run `Zoomout: Open Map`.

Then ask the AI for a change and watch the map light up.

**Try it in 2 minutes:** clone [zoomout-demo](https://github.com/Hariom-Nagar211/zoomout-demo), a small shop app with its map already built. Open it, give the AI the one prompt in its README, and watch the parts it touches light up.

## VS Code panel

Install [Zoomout from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=hariom-nagar.zoomout), or from the terminal:

```
code --install-extension hariom-nagar.zoomout
```

In Cursor, Windsurf or VSCodium, install it from [Open VSX](https://open-vsx.org/extension/hariom-nagar/zoomout) by searching for "Zoomout" in the Extensions view.

To build it from source instead, run `npm run package -w packages/vscode` from the repo root, then `code --install-extension packages/vscode/zoomout.vsix`.

Open it with the command `Zoomout: Open Map`. In the panel:

- Badges (`+`, `~`, `-`) mark boxes that were added, changed or removed by the selected AI turn.
- A dot marks a box with changes made outside the AI (hover it for `Edited outside AI`).
- Files your project ignores through `.gitignore` never appear. Images and files over 1 MB light up, but have no diff.
- `Keep`, in a box's details, marks that box or file as reviewed and clears its highlights, along with everything inside it. It lights up again only when it changes again. It is offered while the turn list is on "All turns".
- `Keep all` clears every highlight at once, and shows how many files are left to review.
- The turn list shows each AI turn; pick one to see only what it changed.
- `Ask AI` copies a prompt about the selected box to your clipboard, ready to paste into the AI chat.

The extension never calls the AI, and it writes only inside `.codemap/`.

To make `Ask AI` also focus the AI's chat input, open Keyboard Shortcuts, find the AI extension's "Focus Input" command, right-click it, choose `Copy Command ID`, and paste that into the `zoomout.assistantFocusCommand` setting.

## Requirements

- Node 20 or newer.
- An AI coding assistant that supports plugins, hooks and skills.
- Code in TypeScript, JavaScript or Python. Files in other languages light up when they change, but their functions and imports are not read yet.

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

## Contributing

Contributions are welcome, from bug reports to new language support. See [CONTRIBUTING.md](CONTRIBUTING.md) to get set up, and look for issues labelled [`good first issue`](https://github.com/Hariom-Nagar211/Zoomout/labels/good%20first%20issue) to start with.

If Zoomout helps you, a star on GitHub helps other people find it.

## License

[MIT](LICENSE)
