# Publishing the VS Code extension

The extension is published to two places: the Visual Studio Marketplace (used by VS Code) and Open VSX (used by VSCodium, Cursor and other editors).

## One-time setup

1. **Marketplace publisher.** Sign in at https://marketplace.visualstudio.com/manage with a Microsoft account and create a publisher. Its ID must match `"publisher"` in `packages/vscode/package.json` (currently `zoomout`); if that ID is taken, pick another and update the field.
2. **Marketplace token.** In Azure DevOps (https://dev.azure.com), create a Personal Access Token with organization "All accessible organizations" and scope **Marketplace → Manage**. Keep it private.
3. **Open VSX.** Sign in at https://open-vsx.org with GitHub, sign the publisher agreement, create an access token, then create the namespace once:

   ```
   npx ovsx create-namespace <publisher> -p <open-vsx-token>
   ```

## Each release

1. Raise `"version"` in `packages/vscode/package.json` (for example `0.1.0` → `0.1.1`).
2. From the repo root, run the checks and build the package:

   ```
   npm test --workspaces
   npm run package -w packages/vscode
   ```

3. Publish the same file to both places:

   ```
   npx vsce publish --no-dependencies --packagePath packages/vscode/zoomout.vsix -p <marketplace-token>
   npx ovsx publish packages/vscode/zoomout.vsix -p <open-vsx-token>
   ```

4. Commit the version bump and tag it, for example `git tag vscode-v0.1.1`.

The listing text comes from `packages/vscode/README.md`, and the icon from `packages/vscode/media/icon.png`.
