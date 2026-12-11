# Statum Lab desktop app

A Tauri 2 wrapper around the lab in `web/`. The installer contains the same static build that GitHub Pages serves, so the lab runs offline in the system webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux). The web build is not changed: Tauri is not a dependency of `web/`.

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
