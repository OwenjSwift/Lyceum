// Lyceum desktop app. The main window shows Lyceum itself. A second, separate window holds Compass:
// you sign in there once, and when a sync is due Lyceum reads your timetable, learning tasks and results
// from inside that window (the same read-only calls the Compass website makes), then hands them to the
// main window. Your Compass password stays inside Compass's own page.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const APP_URL: &str = "https://mylyceum.pages.dev/";
const COLLECTOR: &str = include_str!("../compass-collector.js");
// In the main window: links that would open a new tab open in the normal browser instead.
const MAIN_JS: &str = r#"
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest && e.target.closest('a[href]');
  if (!a) return;
  var url = a.href, ext = a.target === '_blank' || (a.origin && a.origin !== location.origin && /^https?:/.test(url));
  if (!ext || !window.__TAURI_INTERNALS__) return;
  e.preventDefault();
  window.__TAURI_INTERNALS__.invoke('plugin:opener|open_url', { url: url });
}, true);
"#;

// A backstop so the app can never hammer Compass, whatever the page asks for:
// at most 6 syncs in 24 hours and never two within 10 minutes (each sync is about 8 to 12 requests,
// and the collector itself refuses to send more than 40 in one sync).
// Lyceum never types or stores a Compass password, so it can't cause sign-in lockouts.
const MAX_PER_DAY: usize = 6;
const MIN_GAP: Duration = Duration::from_secs(600);

#[derive(Default)]
struct CompassState {
    pending: AtomicBool,
    log: Mutex<Vec<Instant>>,
    // teachers whose name and photo Lyceum already has, so the Compass window doesn't ask for them again
    known: Mutex<Vec<i64>>,
}

fn valid_school(s: &str) -> bool {
    !s.is_empty() && s.len() <= 63 && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

#[tauri::command]
async fn compass_sync(app: AppHandle, state: State<'_, CompassState>, school: String, show: bool, known: Option<Vec<i64>>) -> Result<(), String> {
    if !valid_school(&school) {
        return Err("That Compass address doesn’t look right.".into());
    }
    {
        let mut log = state.log.lock().unwrap();
        let day = Duration::from_secs(24 * 3600);
        log.retain(|t| t.elapsed() < day);
        if log.len() >= MAX_PER_DAY {
            return Err("Compass has synced enough today. It’ll sync again tomorrow.".into());
        }
        if !show {
            if let Some(last) = log.last() {
                if last.elapsed() < MIN_GAP {
                    return Err("Synced a moment ago.".into());
                }
            }
        }
        log.push(Instant::now());
    }
    *state.known.lock().unwrap() = known.unwrap_or_default().into_iter().take(500).collect();
    state.pending.store(true, Ordering::SeqCst);
    let url: Url = format!("https://{school}.compass.education/").parse().map_err(|_| "Bad Compass address".to_string())?;
    if let Some(w) = app.get_webview_window("compass") {
        w.navigate(url).map_err(|e| e.to_string())?;
        if show {
            let _ = w.show();
            let _ = w.set_focus();
        }
    } else {
        WebviewWindowBuilder::new(&app, "compass", WebviewUrl::External(url))
            .title("Compass · Lyceum")
            .inner_size(1040.0, 780.0)
            .center()
            .visible(show)
            .initialization_script(COLLECTOR)
            .build()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

// The Compass window asks this on each page load. Only a sync that Lyceum started gets a yes, once.
#[tauri::command]
fn compass_should_sync(window: WebviewWindow, state: State<'_, CompassState>) -> serde_json::Value {
    let go = window.label() == "compass" && state.pending.swap(false, Ordering::SeqCst);
    let known = if go { state.known.lock().unwrap().clone() } else { Vec::new() };
    serde_json::json!({ "go": go, "known": known })
}

// Passes "now reading learning tasks…" style updates to the sync screen in the main window.
#[tauri::command]
fn compass_progress(app: AppHandle, window: WebviewWindow, step: String, state: String, n: Option<i64>) {
    if window.label() != "compass" || step.len() > 24 || state.len() > 8 {
        return;
    }
    let _ = app.emit_to("main", "compass-progress", serde_json::json!({ "step": step, "state": state, "n": n }));
}

#[tauri::command]
fn compass_login(app: AppHandle, window: WebviewWindow) {
    if window.label() != "compass" {
        return;
    }
    let _ = window.show();
    let _ = window.set_focus();
    let _ = app.emit_to("main", "compass-signin", ());
}

#[tauri::command]
fn compass_done(app: AppHandle, window: WebviewWindow, payload: serde_json::Value) -> Result<(), String> {
    if window.label() != "compass" {
        return Err("Not allowed".into());
    }
    app.emit_to("main", "compass-data", payload).map_err(|e| e.to_string())?;
    let _ = window.hide();
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.set_focus();
    }
    Ok(())
}

// Updates: when the app opens, it checks GitHub for a newer signed release. If there is one, it downloads and
// installs it in the background, then the main window offers "Restart to update".
async fn check_for_update(app: AppHandle) {
    use tauri_plugin_updater::UpdaterExt;
    let Ok(updater) = app.updater() else { return };
    let Ok(Some(update)) = updater.check().await else { return };
    let version = update.version.clone();
    if update.download_and_install(|_, _| {}, || {}).await.is_ok() {
        let _ = app.emit_to("main", "lyceum-update", serde_json::json!({ "version": version }));
    }
}

// App icon chosen in Lyceum's Settings > Customise. The page asks for it on every launch, so the Dock
// (macOS) or the window and taskbar icon (Windows, Linux) matches while Lyceum is open. "classic" puts the
// app's own icon back. When Lyceum isn't running, the Dock shows the app's own icon, as macOS always does.
// On a Mac the Dock shows the picture as it is, so these follow Apple's icon shape: a rounded square with
// a little space and a soft shadow around it, like every other app (made from web/icons/alt).
#[cfg(target_os = "macos")]
const APP_ICONS: &[(&str, &[u8])] = &[
    ("daylight", include_bytes!("../icons/dock/daylight.png")),
    ("paper", include_bytes!("../icons/dock/paper.png")),
    ("pastel", include_bytes!("../icons/dock/pastel.png")),
    ("forest", include_bytes!("../icons/dock/forest.png")),
    ("ocean", include_bytes!("../icons/dock/ocean.png")),
    ("ember", include_bytes!("../icons/dock/ember.png")),
    ("rose", include_bytes!("../icons/dock/rose.png")),
    ("mono", include_bytes!("../icons/dock/mono.png")),
];
#[cfg(not(target_os = "macos"))]
const APP_ICONS: &[(&str, &[u8])] = &[
    ("daylight", include_bytes!("../../web/icons/alt/daylight-512.png")),
    ("paper", include_bytes!("../../web/icons/alt/paper-512.png")),
    ("pastel", include_bytes!("../../web/icons/alt/pastel-512.png")),
    ("forest", include_bytes!("../../web/icons/alt/forest-512.png")),
    ("ocean", include_bytes!("../../web/icons/alt/ocean-512.png")),
    ("ember", include_bytes!("../../web/icons/alt/ember-512.png")),
    ("rose", include_bytes!("../../web/icons/alt/rose-512.png")),
    ("mono", include_bytes!("../../web/icons/alt/mono-512.png")),
];

#[tauri::command]
fn set_app_icon(app: AppHandle, name: String) -> Result<(), String> {
    let bytes: Option<&'static [u8]> = if name == "classic" {
        None
    } else {
        Some(APP_ICONS.iter().find(|(n, _)| *n == name).map(|(_, b)| *b).ok_or("Unknown icon")?)
    };
    #[cfg(target_os = "macos")]
    app.run_on_main_thread(move || set_dock_icon(bytes)).map_err(|e| e.to_string())?;
    #[cfg(not(target_os = "macos"))]
    {
        let img = match bytes {
            Some(b) => tauri::image::Image::from_bytes(b).map_err(|e| e.to_string())?,
            None => match app.default_window_icon() {
                Some(i) => i.clone().to_owned(),
                None => return Ok(()),
            },
        };
        for w in app.webview_windows().values() {
            let _ = w.set_icon(img.clone());
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn set_dock_icon(bytes: Option<&'static [u8]>) {
    use objc2::{AllocAnyThread, MainThreadMarker};
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::NSData;
    let Some(mtm) = MainThreadMarker::new() else { return };
    let app = NSApplication::sharedApplication(mtm);
    let img = bytes.and_then(|b| NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(b)));
    #[allow(unused_unsafe)]
    unsafe {
        app.setApplicationIconImage(img.as_deref());
    }
}

#[tauri::command]
fn restart_app(app: AppHandle, window: WebviewWindow) {
    if window.label() == "main" {
        app.restart();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(CompassState::default())
        .invoke_handler(tauri::generate_handler![compass_sync, compass_should_sync, compass_done, compass_login, compass_progress, restart_app, set_app_icon])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(APP_URL.parse().unwrap()))
                .title("Lyceum")
                .inner_size(1280.0, 840.0)
                .min_inner_size(380.0, 560.0)
                .center()
                .initialization_script(MAIN_JS)
                .build()?;
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                // give the window a moment to load first, so it hears about the update
                std::thread::sleep(Duration::from_secs(20));
                check_for_update(handle).await;
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the Compass window just hides it, so you stay signed in.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "compass" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Lyceum");
}
