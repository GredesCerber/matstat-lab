# Releasing the desktop app

The desktop app (`desktop/`, Tauri 2) is built and published by GitHub Actions. Nothing is built on a laptop.

- `.github/workflows/release.yml` runs when a `v*` tag is pushed (or by hand: Actions → release → Run workflow, with an existing tag). It checks the version, builds Windows, macOS and Linux, and publishes a GitHub Release named after the tag. It never runs on pull requests and never touches GitHub Pages.
- `.github/workflows/desktop-build.yml` does the building. On a pull request that touches `desktop/` or these workflows it runs as a build check: unsigned, nothing is published, the installers are attached to the run as artifacts (`desktop-windows`, `desktop-macos`, `desktop-linux`).

## Download links

Every release uses the same asset names, so these links always download the newest release:

| Platform | Link |
|---|---|
| Windows 10/11 x64 | https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-windows-x64-setup.exe |
| macOS (Apple Silicon and Intel, universal) | https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-macos-universal.dmg |
| Linux x86_64, AppImage | https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-x86_64.AppImage |
| Linux x86_64, Debian/Ubuntu package | https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-amd64.deb |

Updater files in the same release (used by the app, not by people):

- `latest.json`: https://github.com/GredesCerber/matstat-lab/releases/latest/download/latest.json, the endpoint in `desktop/src-tauri/tauri.conf.json` → `plugins.updater.endpoints`.
- `StatumLab-macos-universal.app.tar.gz` and a `.sig` signature next to the Windows installer, the AppImage and the macOS archive.

`latest.json` links to the files of its own tag (`/releases/download/vX.Y.Z/...`), so an update downloads exactly the version it announced. A tag with a hyphen (`v1.3.0-beta.1`) is published as a pre-release; `latest` and the updater skip it.

The Windows installer carries the WebView2 bootstrapper (`webviewInstallMode: embedBootstrapper`): on a PC without WebView2 it installs it, which needs internet once.

## One-time setup: the update signing key

The in-app updater only installs files signed with the project's key. The captain makes the key pair once, on their own machine:

```sh
npx --prefix desktop tauri signer generate -w ~/.tauri/statum-lab.key
```

It asks for a password and writes two files: `~/.tauri/statum-lab.key` (private) and `~/.tauri/statum-lab.key.pub` (public).

1. **Private key → the `release-signing` environment.** GitHub → Settings → Environments → `release-signing` → Environment secrets (not repository secrets, which a workflow on any branch can read):
   - `TAURI_SIGNING_PRIVATE_KEY`: the whole content of `statum-lab.key`.
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password you typed.
2. **Public key → config.** Put the content of `statum-lab.key.pub` into `desktop/src-tauri/tauri.conf.json` → `plugins.updater.pubkey`, replacing the `REPLACE_WITH_TAURI_UPDATER_PUBLIC_KEY …` placeholder, and merge that change.
3. Keep the private key and password in a password manager. Never commit them. If the key is lost, installed apps can no longer be updated in place: users have to download the installer again.

Set the environment up with:

- **Required reviewers:** the owner, with "Prevent self-review" off. Every signed build then waits for the owner's approval. Approve only runs you started yourself.
- **Deployment branches and tags:** the tag pattern `v*`, and the branch `main` for publishing a tag again.

Put the key into the environment first, then delete the repository secrets of the same name. While a repository secret exists, a signed build still works without the environment's key and approval, and workflows on other branches can read it.

A tag ruleset on `v*` (creation, update and deletion restricted, bypass for the admin role only) keeps release tags to the owner.

A release without the key fails and publishes nothing. So does a release signed with a key other than the one in `tauri.conf.json`.

## Cutting a release

1. Bump the version in `desktop/src-tauri/tauri.conf.json` → `version` (and `desktop/src-tauri/Cargo.toml` → `version` to the same value), for example `1.2.3`. Merge it to `main` through a pull request.
2. Tag that commit on `main` with an annotated tag whose message is the release notes, and push the tag:

   ```sh
   git checkout main && git pull
   git tag -a v1.2.3 -m "Faster globe on old laptops
   Explorer: Bernoulli law and both variance divisors
   Journal: export and import a run"
   git push origin v1.2.3
   ```

   For longer notes, write them in a file and use `git tag -a --cleanup=whitespace v1.2.3 -F notes.md`. Without `--cleanup=whitespace`, git deletes every line that starts with `#`, so Markdown headings would disappear. The message is used as is (Markdown and Russian are fine) for the release page and for `notes` in `latest.json`. The desktop app's update dialog shows the **first 3 non-empty lines**, so put the most important changes first. A signed tag's signature block is left out. A lightweight tag (`git tag v1.2.3`) or an empty message gives `latest.json` the notes `Statum Lab v1.2.3`; a new release page then gets GitHub's generated notes, and an existing release page keeps the notes it has. The release still publishes.

3. Watch Actions → release and approve the waiting `release-signing` jobs ("Review deployments"). Signed builds compile without the Rust cache, so they take longer than a pull request build. The `verify` job fails at once, naming both versions, if the tag and the config disagree; fix the config or the tag (`git tag -d v1.2.3 && git push origin :refs/tags/v1.2.3`) and push again.
4. When it is green, the release `v1.2.3` has the four installers, the updater files and `latest.json`, and the links above serve it.

Re-running the workflow for the same tag (Actions → release → Run workflow → **Use workflow from: main** → tag `v1.2.3`) replaces the files of that release and takes the notes from the tag message again. Do not pick an old tag under "Use workflow from": the tag `v1.0.0` carries the old workflow, which does not use the environment and would replace signed installers with unsigned ones.

## What users see: the app is not code-signed

The installers are not signed with an Apple or Microsoft certificate (that costs money and needs company accounts). The update signature above is separate and only protects updates. So on first install:

- **Windows:** SmartScreen says "Windows protected your PC". Click **More info → Run anyway**.
- **macOS:** "Statum Lab can't be opened because Apple cannot check it for malicious software". In Finder, right-click (or Control-click) the app → **Open**, then **Open** again in the dialog. On macOS 15 and later, if there is no Open button: System Settings → Privacy & Security → **Open Anyway**. If macOS says the app "is damaged", run `xattr -cr "/Applications/Statum Lab.app"` in Terminal once.
- **Linux AppImage:** make it executable first: `chmod +x StatumLab-linux-x86_64.AppImage`. The `.deb` installs with `sudo apt install ./StatumLab-linux-amd64.deb`.
