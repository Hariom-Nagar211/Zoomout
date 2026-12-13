# Publishing the VS Code extension

The extension is published to two places: the Visual Studio Marketplace (used by VS Code) and Open VSX (used by VSCodium, Cursor and other editors). It is listed as `hariom-nagar.zoomout`.

## One-time setup

1. **Marketplace publisher.** Sign in at https://marketplace.visualstudio.com/manage with a Microsoft account and create a publisher. The publisher ID is `hariom-nagar`; it must match `"publisher"` in `packages/vscode/package.json`.
2. **Open VSX.** Sign in at https://open-vsx.org with GitHub, sign the publisher agreement, create an access token, then create the namespace once:

   ```
   npx ovsx create-namespace hariom-nagar -p <open-vsx-token>
   ```

The Marketplace needs no token: the package is uploaded on the publisher page. (Command-line publishing with `vsce publish` needs a global Azure DevOps token, which Microsoft no longer issues.)

## Each release

1. Raise `"version"` in `packages/vscode/package.json` (for example `0.1.0` → `0.1.1`).
2. From the repo root, run the checks and build the package:

   ```
   npm test --workspaces
   npm run package -w packages/vscode
   ```

3. Publish the same file to both places:
   - **Marketplace:** open https://marketplace.visualstudio.com/manage/publishers/hariom-nagar, choose **…** → **Update** on Zoomout, and upload `packages/vscode/zoomout.vsix`. It goes live once the Marketplace has verified it, usually within minutes.
   - **Open VSX:**

     ```
     npx ovsx publish packages/vscode/zoomout.vsix -p <open-vsx-token>
     ```

4. Commit the version bump and tag it, for example `git tag vscode-v0.1.1`.

The listing text comes from `packages/vscode/README.md`, and the icon from `packages/vscode/media/icon.png`.
