fn main() {
    // The app's own commands get permissions (allow-compass-sync and so on) that the capability files hand out per window.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["compass_sync", "compass_should_sync", "compass_done", "compass_login", "compass_progress", "restart_app", "set_app_icon"]),
    ))
    .expect("failed to run tauri-build");
}
