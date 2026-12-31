use tauri::{Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// Runs before the lab loads. Links that ask for a new tab (target="_blank") and
/// window.open calls become ordinary navigations, which the navigation guard below
/// hands to the system browser, so external links never open inside the app window.
const EXTERNAL_LINKS_SCRIPT: &str = r#"
(() => {
  const toSameView = (url) => { window.location.href = url; };
  window.open = (url) => { if (url) toSameView(String(url)); return null; };
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link && link.target === '_blank') {
      event.preventDefault();
      toSameView(link.href);
    }
  }, true);
})();
"#;

/// True when the URL belongs to the bundled lab (or the dev server), so it may load in the window.
fn is_app_url(url: &Url) -> bool {
    match url.scheme() {
        // Bundled assets: tauri://localhost (macOS, Linux) and http(s)://tauri.localhost (Windows).
        "tauri" => true,
        "http" | "https" => matches!(url.host_str(), Some("tauri.localhost"))
            || (cfg!(debug_assertions) && matches!(url.host_str(), Some("127.0.0.1") | Some("localhost"))),
        // Internal documents the webview itself creates.
        "about" | "blob" | "data" => true,
        _ => false,
    }
}

/// Whether this install can update itself in place (#534). The web app asks before it checks for an update.
/// - Debug builds (`tauri dev`) never update: there is no installed app to replace.
/// - On Linux only the AppImage updates in place (Tauri sets `APPIMAGE` when it runs); a .deb install is updated
///   by installing the newer .deb, and `latest.json` carries no .deb entry, so it is not offered there.
#[tauri::command]
fn updater_supported() -> bool {
    if cfg!(debug_assertions) {
        return false;
    }
    if cfg!(target_os = "linux") {
        return std::env::var_os("APPIMAGE").is_some();
    }
    true
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // The update check and the dialog live in the web app (web/src/app/desktop-update.tsx); these plugins give it
        // the signed download and install (updater) and the restart afterwards (process).
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![updater_supported])
        .setup(|app| {
            let handle = app.handle().clone();
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Statum Lab")
                .inner_size(1280.0, 800.0)
                .min_inner_size(360.0, 640.0)
                .resizable(true)
                .initialization_script(EXTERNAL_LINKS_SCRIPT)
                .on_navigation(move |url| {
                    if is_app_url(url) {
                        return true;
                    }
                    // External link: open http(s) and mailto links in the system browser and keep the lab in place.
                    // Any other scheme (file:, javascript:, custom) is refused outright.
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                });
            // WKWebView cancels every download unless the app accepts it, so the journal's "Export JSON" and
            // "Export CSV" did nothing on macOS (#603). The file goes to the Downloads folder under its own name.
            // Windows and Linux save files without a handler, and there one would hide the webview's own notice.
            #[cfg(target_os = "macos")]
            let window = window.on_download(|_, _| true);
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Statum Lab");
}
