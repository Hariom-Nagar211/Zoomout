# Hide the side panel: design

## Why

The map panel's right-hand side panel (Details / Turns) is always shown at a fixed 280px. People who want to read the graph at full width cannot close it. Zoomout's pitch is that you work from the graph, so the graph should be able to take the whole panel.

## Goals

- A toggle in the top bar, at the right end after `Keep`: it reads `Hide panel` while the side panel is open and `Show panel` while it is closed.
- While closed, the map (and the file list or file view) uses the full width.
- Clicking a box while the panel is closed selects and highlights it as usual, but does not reopen the panel. `Show panel` then shows that box's details.
- The choice survives switching away from the Zoomout tab and reloading the window.

## Non-goals

- Resizing the side panel by dragging (could come later).
- Fixing the overlapping edge labels (a separate fix).

## Anti-goals

- The panel must never reopen on its own: that would undo the user's choice.

## Approaches

1. **Toggle in the top bar, flag saved by the extension** (picked). The webview sends `{ type: 'sidePanel', open }` on each toggle; the extension stores it in `globalState` (a per-user layout preference, shared across projects) and writes it into the page as `<body data-side-panel>`, which the webview reads on start. The message never reaches the Controller.
2. Toggle in the top bar, flag kept only in the webview (React state or the webview's saved state). Dropped: the panel is created with `retainContextWhenHidden` and no panel serializer, so the webview already survives tab switches, and nothing webview-side survives a window reload or reopening the panel.
3. A close button inside the side panel plus a reopen handle on the canvas edge. Two controls in two places instead of one toggle; the reopen handle is easy to miss.

## Left to the builder

- Button styling, matching the existing top-bar buttons.
