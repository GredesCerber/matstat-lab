# Statum Lab desktop app

A Tauri 2 wrapper around the lab in `web/`. The installer contains the same static build that GitHub Pages serves, so the lab runs offline in the system webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux). The web build is the same one Pages serves: the only Tauri code in `web/` is the update prompt (below), a lazy chunk that a browser never loads.

## Prerequisites

- Node.js 22 and npm.
- Rust stable (`rustup`), see the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS:
  - **Windows:** Microsoft C++ Build Tools. WebView2 is installed by the installer if it is missing.
  - **macOS:** Xcode Command Line Tools.
  - **Linux:** `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev`, `libayatana-appindicator3-dev`, `libssl-dev`, `pkg-config`, `build-essential`.

## Build

```sh
npm --prefix desktop ci
npm --prefix desktop run build
```

`build` first builds `web/` with a relative base (`--base=./`), then packages it. Bundles are written to `desktop/src-tauri/target/release/bundle/`:

- Windows: `nsis/*.exe` installer
- macOS: `dmg/*.dmg` and `macos/Statum Lab.app`
- Linux: `appimage/*.AppImage` and `deb/*.deb`

Installers are built per OS. Cross-compiling is not supported.

## Run locally

```sh
npm --prefix desktop run dev
```

This starts the Vite dev server on `127.0.0.1:5173` and opens the window against it.

## Version

The version is set once, in `desktop/src-tauri/tauri.conf.json` (`version`), and it is what the installers use. `desktop/src-tauri/Cargo.toml` has a `version` field because Cargo requires one; keep it equal to the config value.

## Behaviour

- Links that open in a new tab, and `window.open` calls, open in the system browser. The lab window stays on the lab.
- Settings and saved runs are kept in the webview's local storage, so they survive restarts.
- The window opens at 1280×800 with a minimum of 360×640.

## Updates

On start the app checks `latest.json` of the newest GitHub release (`plugins.updater` in `tauri.conf.json`). If that release is newer, a dialog in the app's language names both versions, shows the first lines of the release notes and offers **Update** and **Later**:

- **Update** downloads the installer with a progress bar, checks its signature against `plugins.updater.pubkey`, installs it and restarts the app. Settings and saved runs stay (the app identifier, and so the webview storage, does not change).
- **Later** closes the dialog; it asks again on the next start, not again in the same session.
- No network, a failed check, a bad signature or a failed install show nothing to the user; the error goes to the developer console only.

Where it runs: Windows (NSIS install), macOS, and the Linux AppImage. A Linux `.deb` install and `tauri dev` do not check (the `updater_supported` command in `src/lib.rs`): a `.deb` is updated by installing the newer `.deb`.

The code: `web/src/app/desktop-update.ts` (decision logic, unit-tested in `web/tests/unit/desktop-update.test.mjs`) and `web/src/app/desktop-update.tsx` (the dialog, loaded only when the page runs inside Tauri). The capability file `src-tauri/capabilities/default.json` allows only the update check, the download and install, and the restart.
