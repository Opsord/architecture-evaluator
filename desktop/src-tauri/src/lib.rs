mod backend;

use backend::{BackendManager, BackendStatus};
use tauri::{AppHandle, Manager, RunEvent, State};

#[tauri::command]
fn get_backend_status(manager: State<'_, BackendManager>) -> BackendStatus {
    manager.status()
}

#[tauri::command]
fn restart_backend(app: AppHandle, manager: State<'_, BackendManager>) -> BackendStatus {
    manager.restart(app)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let backend_manager = BackendManager::new();
    let shutdown_manager = backend_manager.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(backend_manager.clone())
        .invoke_handler(tauri::generate_handler![get_backend_status, restart_backend])
        .setup(move |app| {
            let manager = app.state::<BackendManager>().inner().clone();
            manager.start_async(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Architecture Evaluator desktop application")
        .run(move |_app_handle, event| {
            if matches!(event, RunEvent::Exit) {
                shutdown_manager.shutdown();
            }
        });
}
