mod backend;

use backend::{BackendManager, BackendStatus};
use tauri::{AppHandle, Manager, RunEvent, State};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
fn get_backend_status(manager: State<'_, BackendManager>) -> BackendStatus {
    manager.status()
}

#[tauri::command]
fn restart_backend(app: AppHandle, manager: State<'_, BackendManager>) -> BackendStatus {
    manager.restart(app)
}

#[tauri::command]
async fn pick_project_folder(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let picked = app
            .dialog()
            .file()
            .set_title("Select project folder to analyze")
            .blocking_pick_folder();
        match picked {
            Some(file_path) => file_path
                .into_path()
                .map(|p| Some(p.to_string_lossy().into_owned()))
                .map_err(|e| format!("Invalid folder path: {e}")),
            None => Ok(None),
        }
    })
    .await
    .map_err(|e| format!("Folder dialog failed: {e}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let backend_manager = BackendManager::new();
    let shutdown_manager = backend_manager.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(backend_manager.clone())
        .invoke_handler(tauri::generate_handler![
            get_backend_status,
            restart_backend,
            pick_project_folder
        ])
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
