# Zoomout

**See what your AI coding agent changed, on a live map of your codebase.**

Zoomout shows your code as a layered map: the app, its areas, the modules inside them, their files and functions. Double-click to zoom in, use the crumbs to zoom out.

After every AI turn it marks what changed:

- **Badges** (`+` added, `~` changed, `-` removed) with the turn number, on every box up the tree.
- **A short note** on each changed box, such as "added `refund()`, new import from Billing". Changed TypeScript, JavaScript and Python tests are always named or counted.
- **Every file, not only code:** styles, SQL, config and tests light up the box they belong to, or a "Project files" box.
- **Ghosts** for removed files and boxes, and green or red arrows for links the turn added or cut.
- **A quiet dot** for edits you made yourself.
- **Show diff** for any box, against the copy saved before the turn.
- **Turn list** with each prompt and the AI's closing message.
- **Keep** a box or file once you've reviewed it, and its highlight clears. **Keep all** shows how many files are left, and clears the rest at once.
- **Ask AI** copies a box's description and files to the clipboard, ready to paste into the AI chat.

## Requirements

Zoomout reads the functions and imports of TypeScript, JavaScript and Python. Files in other languages light up when they change.

The map is built by the Zoomout plugin for your AI coding assistant. Install it and run `/zoomout:map` once in your project; see the [project page](https://github.com/Hariom-Nagar211/Zoomout#install).

Then open the panel with **Zoomout: Open Map**, or click **Zoomout** in the status bar.

## Privacy

The extension never calls the AI and never uses the network. It writes only inside your project's `.codemap/` folder, and nothing at all in a folder without one.
