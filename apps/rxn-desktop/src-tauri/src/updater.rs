//! Tauri's updater, behind the build flag `updater` (off by default) — on once the installers are signed, since an
//! update is checked against the operator's update key before it installs.
//!
//! Only at the start, before any trading: when a newer RXN is published, the system asks once — «Update» or «Later».
//! «Update» downloads, checks the signature and restarts the app; positions and the Guard stay on Hyperliquid
//! meanwhile. Nothing installs without the person's «Update».

#[cfg(feature = "updater")]
use tauri::{AppHandle, Builder, Runtime};

/// The updater and the dialog that asks before it installs.
#[cfg(feature = "updater")]
pub fn plugins<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder.plugin(tauri_plugin_updater::Builder::new().build()).plugin(tauri_plugin_dialog::init())
}

#[cfg(feature = "updater")]
pub fn check<R: Runtime>(app: AppHandle<R>) {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
    use tauri_plugin_updater::UpdaterExt;
    tauri::async_runtime::spawn(async move {
        let update = match app.updater() {
            Ok(updater) => updater.check().await,
            Err(error) => Err(error),
        };
        let update = match update {
            Ok(Some(update)) => update,
            Ok(None) => return,
            Err(error) => {
                eprintln!("RXN: no update check ({error})");
                return;
            }
        };
        let asked = app.clone();
        app.dialog()
            .message(format!("RXN {} is ready. The app restarts to update.", update.version))
            .title("RXN")
            .kind(MessageDialogKind::Info)
            .buttons(MessageDialogButtons::OkCancelCustom("Update".into(), "Later".into()))
            .show(move |yes| {
                if !yes {
                    return;
                }
                tauri::async_runtime::spawn(async move {
                    match update.download_and_install(|_, _| {}, || {}).await {
                        Ok(()) => asked.restart(),
                        Err(error) => eprintln!("RXN: the update did not install ({error})"),
                    }
                });
            });
    });
}

#[cfg(not(feature = "updater"))]
pub fn check<R: tauri::Runtime>(_app: tauri::AppHandle<R>) {}
