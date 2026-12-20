# Contributing to Zoomout

Thanks for your interest in Zoomout. Bug reports, ideas, docs fixes and code are all welcome, and you don't need to be an expert to help.

## Ways to help

- **Try it and tell us what broke.** Run Zoomout on your own project, or on the [demo app](https://github.com/Hariom-Nagar211/zoomout-demo), and [open an issue](https://github.com/Hariom-Nagar211/Zoomout/issues/new) for anything confusing or wrong.
- **Pick a starter issue.** Issues labelled [`good first issue`](https://github.com/Hariom-Nagar211/Zoomout/labels/good%20first%20issue) are small and self-contained, and each one says which files to look at.
- **Add a language.** Zoomout reads TypeScript, JavaScript and Python today. Issues labelled [`help wanted`](https://github.com/Hariom-Nagar211/Zoomout/labels/help%20wanted) include adding more.
- **Improve the docs.** If something in the README tripped you up, a PR that fixes it helps the next person.

If you plan a bigger change, open an issue first so we can agree on the approach before you write the code.

## How the repo is laid out

Zoomout is an npm workspaces monorepo in strict TypeScript, tested with [vitest](https://vitest.dev).

| Package | What it does |
|---|---|
| [`packages/core`](packages/core) | Reads the code (tree-sitter parsers in `src/parse/`, import resolvers in `src/resolve/`), builds and stores the map, and diffs it after each AI turn. |
| [`packages/plugin`](packages/plugin) | The plugin for your AI coding assistant: the `/zoomout:map` and `/zoomout:regroup` skills, and the hooks that record each turn into `.codemap/`. `bin/zoomout.mjs` is a committed bundle of `core`. |
| [`packages/vscode`](packages/vscode) | The VS Code panel. The extension host lives in `src/`, and the React webview (using `@xyflow/react` and `elkjs` for layout) in `webview/`. |

## Set up

You need Node 20 or newer and git.

```
git clone https://github.com/Hariom-Nagar211/Zoomout.git
cd Zoomout
npm install
npm test
```

`npm test` runs every package's tests. To run one package, use for example `npm test -w packages/core`.

### Run the VS Code panel from source

```
npm run build -w packages/vscode
code --extensionDevelopmentPath="$(pwd)/packages/vscode" /path/to/a/project
```

This opens a new VS Code window with your local build loaded. Run `Zoomout: Open Map` there. The demo app is a good project to open, because its map is already built. After changing the code, run the build again and reload that window.

To build an installable package instead, run `npm run package -w packages/vscode`, which writes `packages/vscode/zoomout.vsix`.

### Run the plugin from source

In your AI coding assistant, add your clone as a plugin marketplace and install from it:

```
/plugin marketplace add /path/to/your/Zoomout
/plugin install zoomout@zoomout
```

Start a new chat afterwards so the skills and hooks load.

## Rules the tests check

The tests enforce a few rules, so you'll find out quickly if a change breaks one:

- **After you change `packages/core`, rebuild the plugin bundle** with `npm run bundle -w packages/plugin`, and commit the updated `packages/plugin/bin/zoomout.mjs`. A test fails if the bundle is out of date.
- **The VS Code extension never uses the network or calls an AI.** It only reads the project and writes inside `.codemap/`. A test scans the built webview for network URLs.
- **The repo stays vendor-neutral.** Files and commit messages say "AI" or "the AI coding assistant" rather than naming a specific product or company. A test checks every tracked file and commit message.

## Making a pull request

1. Fork the repo and create a branch, such as `fix/edge-labels` or `feat/go-support`.
2. Make your change and add or update tests for it.
3. Run `npm test` and make sure everything passes.
4. Write commit messages in the style the history already uses: `type(scope): what changed`, for example `fix(vscode): keep the side panel width after a reload`. The types are `feat`, `fix`, `docs`, `chore`, `test` and `refactor`. The scope is the package, if there is one.
5. Open the PR and say what it changes and why. For anything visible in the panel, a screenshot or short GIF helps a lot.

CI runs the tests on every PR. A maintainer will review it, usually within a few days.

## Reporting a bug

A good bug report includes:

- what you did, what you expected, and what happened instead;
- your OS, your VS Code version, and your project's language;
- the exact text of any error message Zoomout showed, and anything in the Problems banner at the top of the panel.

If you can share a small repo that shows the problem, even better.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
