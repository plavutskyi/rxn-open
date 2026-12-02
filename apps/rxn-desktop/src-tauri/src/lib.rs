//! RXN on the desktop: rxn.gg/trade in windows of its own.
//!
//! The shell around the terminal — never a second terminal: every price, order and signature is rxn.gg's own page,
//! with the same engine, the same Review and the same key rules as in a browser. The shell adds the frame (windows on
//! several monitors that come back where they stood), the scalper's keys across the whole window, the system's
//! notifications, and — behind build flags the operator turns on — the system's key store and the updater. With a bot
//! driven, closing the terminal leaves the bots running off the screen, RXN in the tray (`tray.rs`).

mod bridge;
mod config;
mod layout;
mod notify;
mod pilot;
mod policy;
mod proxy;
mod tray;
mod updater;
mod vault;
mod wallet;
mod windows;
mod ws_proxy;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;

/// The commands rxn.gg may call (`build.rs` makes a permission of each; `capabilities/` grants them to rxn.gg only).
pub const COMMANDS: &[&str] = &[
    "rxn_notify",
    "rxn_new_desk",
    "rxn_close_block",
    "rxn_vault_get",
    "rxn_vault_put",
    "rxn_vault_put_if_absent",
    "rxn_vault_delete",
    "rxn_wallet_ask",
    "rxn_wallet_answer",
    "rxn_wallet_cancel",
    "rxn_pilot_lease",
    "rxn_pilot_release",
    "rxn_pilot_live",
    "rxn_close_desk",
    "rxn_net_get",
    "rxn_net_set",
    "rxn_net_ping",
    "rxn_net_exchange",
    "rxn_net_info",
    "rxn_net_ws_open",
    "rxn_net_ws_send",
    "rxn_net_ws_close",
];

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let site = config::site();
    #[cfg_attr(not(feature = "updater"), allow(unused_mut))]
    let mut builder = tauri::Builder::default()
        // First: a second start of the app brings the running one to the front instead; one started by the system with an
        // `rxn://` address hands it to the running app (the wallet's answer, `wallet.rs`).
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // A wallet's answer brings forward the window that asked (`wallet::on_open`), not the first desk.
            // Off the screen with its bots running, every window comes back as it stood (`tray.rs`).
            if !args.iter().any(|arg| arg.starts_with(&format!("{}://", wallet::SCHEME))) {
                tray::back(app)
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_window_state::Builder::default().with_state_flags(windows::WINDOW_STATE).build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .manage(notify::Pace::default())
        .manage(vault::system())
        .manage(wallet::Asks::default())
        .manage(pilot::Leases::default())
        .manage(tray::Away::default())
        .manage(ws_proxy::WsHub::default())
        .invoke_handler(tauri::generate_handler![
            notify::rxn_notify,
            windows::rxn_new_desk,
            windows::rxn_close_block,
            vault::rxn_vault_get,
            vault::rxn_vault_put,
            vault::rxn_vault_put_if_absent,
            vault::rxn_vault_delete,
            wallet::rxn_wallet_ask,
            wallet::rxn_wallet_answer,
            wallet::rxn_wallet_cancel,
            pilot::rxn_pilot_lease,
            pilot::rxn_pilot_release,
            pilot::rxn_pilot_live,
            windows::rxn_close_desk,
            proxy::rxn_net_get,
            proxy::rxn_net_set,
            proxy::rxn_net_ping,
            proxy::rxn_net_exchange,
            proxy::rxn_net_info,
            ws_proxy::rxn_net_ws_open,
            ws_proxy::rxn_net_ws_send,
            ws_proxy::rxn_net_ws_close,
        ])
        .setup(move |app| {
            let vault_ready = app.state::<vault::Vault>().ready();
            let config_dir = app.path().app_config_dir().ok();
            let layout_path = config_dir.as_ref().map(|dir| dir.join(layout::FILE));
            let net_path = config_dir.as_ref().map(|dir| dir.join(proxy::FILE));
            app.manage(proxy::NetRouter::load(net_path));
            app.manage(windows::Shell::new(site.clone(), vault_ready, layout_path));
            #[cfg(debug_assertions)]
            if site.origin != "https://rxn.gg" {
                dev_capabilities(app, &site)?;
            }
            let handle = app.handle().clone();
            // `rxn://` is this app's: the installer says so to the system, and so does every start (a copy run as it is).
            // A development build takes it only when asked (`RXN_DESKTOP_DEEP_LINK=1`), so that being started never
            // takes the address from the installed app.
            #[cfg(any(windows, target_os = "linux"))]
            if !cfg!(debug_assertions) || std::env::var("RXN_DESKTOP_DEEP_LINK").as_deref() == Ok("1") {
                if let Err(error) = app.deep_link().register_all() {
                    eprintln!("RXN: rxn:// is not this app's ({error}); a wallet in the browser cannot answer");
                }
            }
            let answers = handle.clone();
            app.deep_link().on_open_url(move |event| wallet::on_open(&answers, &event.urls()));
            // No tray at the start: it is built once, at the first close with a bot driven, and kept (`tray.rs`).
            windows::open_main(&handle)?;
            windows::restore(&handle);
            updater::check(handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            let app = window.app_handle();
            match event {
                // The first desk is the app: closing it closes every window, and the layout is kept as it was — unless a
                // window drives a bot now: then every window goes off the screen and the bots go on.
                WindowEvent::CloseRequested { api, .. } if window.label() == policy::MAIN => {
                    let quitting = app.state::<windows::Shell>().quitting();
                    match pilot::on_close(app.state::<pilot::Leases>().live_total(std::time::Instant::now()), quitting)
                    {
                        pilot::OnClose::Away => {
                            api.prevent_close();
                            tray::away(app);
                        }
                        pilot::OnClose::Quit => {
                            windows::closing(app);
                            app.exit(0);
                        }
                    }
                }
                // A block's window closed by the person: its page first says so to the desk, which takes it back.
                WindowEvent::CloseRequested { api, .. } if windows::let_go(app, window.label()) => api.prevent_close(),
                // A window the person closed is not opened again at the next start; the autopilot's leases it held go,
                // so the next desk window drives the bots.
                WindowEvent::Destroyed => {
                    app.state::<ws_proxy::WsHub>().close_window(window.label());
                    app.state::<pilot::Leases>().release_window(window.label());
                    if window.label() != policy::MAIN {
                        windows::remember(app, Some(window.label()))
                    }
                }
                _ => {}
            }
        });
    #[cfg(feature = "updater")]
    {
        builder = updater::plugins(builder);
    }
    let app = builder.build(tauri::generate_context!()).expect("RXN did not start");
    app.run(|app, event| match event {
        RunEvent::ExitRequested { .. } => windows::closing(app),
        // macOS: RXN's icon in the Dock clicked while its windows are off the screen — every window back, as from the tray.
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => tray::back(app),
        _ => {}
    });
}

/// A debug build on a local RXN (`RXN_DESKTOP_START`): the same grants as `capabilities/` give rxn.gg, to that origin.
#[cfg(debug_assertions)]
fn dev_capabilities<R: tauri::Runtime>(app: &tauri::App<R>, site: &config::Site) -> tauri::Result<()> {
    use tauri::ipc::CapabilityBuilder;
    let permit = |name: &str| format!("allow-{}", name.replace('_', "-"));
    let desk = CapabilityBuilder::new("dev-desk")
        .remote(site.pattern())
        .local(false)
        .windows(["main", "desk-*"])
        .permission(permit("rxn_notify"))
        .permission(permit("rxn_new_desk"))
        .permission(permit("rxn_vault_get"))
        .permission(permit("rxn_vault_put"))
        .permission(permit("rxn_vault_put_if_absent"))
        .permission(permit("rxn_vault_delete"))
        .permission(permit("rxn_wallet_ask"))
        .permission(permit("rxn_wallet_answer"))
        .permission(permit("rxn_wallet_cancel"))
        .permission(permit("rxn_pilot_lease"))
        .permission(permit("rxn_pilot_release"))
        .permission(permit("rxn_pilot_live"))
        .permission(permit("rxn_close_desk"))
        .permission(permit("rxn_net_get"))
        .permission(permit("rxn_net_set"))
        .permission(permit("rxn_net_ping"))
        .permission(permit("rxn_net_exchange"))
        .permission(permit("rxn_net_info"))
        .permission(permit("rxn_net_ws_open"))
        .permission(permit("rxn_net_ws_send"))
        .permission(permit("rxn_net_ws_close"));
    let block = CapabilityBuilder::new("dev-block")
        .remote(site.pattern())
        .local(false)
        .windows(["rxn-window-*"])
        .permission(permit("rxn_notify"))
        .permission(permit("rxn_close_block"));
    app.add_capability(desk)?;
    app.add_capability(block)
}

#[cfg(test)]
mod tests {
    use super::COMMANDS;

    fn capability(raw: &str) -> serde_json::Value {
        serde_json::from_str(raw).expect("a capability is JSON")
    }

    /// Only rxn.gg reaches the shell, never the app's own first screen, and only through the app's own commands — no
    /// plugin's (no file system, no shell, no window control).
    #[test]
    fn capabilities_grant_rxn_gg_the_apps_commands_only() {
        let allowed: Vec<String> = COMMANDS.iter().map(|c| format!("allow-{}", c.replace('_', "-"))).collect();
        for raw in [include_str!("../capabilities/desk.json"), include_str!("../capabilities/block.json")] {
            let cap = capability(raw);
            assert_eq!(cap["remote"]["urls"], serde_json::json!(["https://rxn.gg/*"]));
            assert_eq!(cap["local"], serde_json::json!(false));
            for permission in cap["permissions"].as_array().unwrap() {
                let name = permission.as_str().expect("a plain permission");
                assert!(allowed.iter().any(|a| a == name), "{name} is not one of the app's commands");
            }
        }
    }

    /// A block's window never reaches the key store and opens no desk.
    #[test]
    fn a_blocks_window_gets_notifications_and_its_own_close_only() {
        let block = capability(include_str!("../capabilities/block.json"));
        assert_eq!(block["windows"], serde_json::json!(["rxn-window-*"]));
        assert_eq!(block["permissions"], serde_json::json!(["allow-rxn-notify", "allow-rxn-close-block"]));
        let desk = capability(include_str!("../capabilities/desk.json"));
        assert_eq!(desk["windows"], serde_json::json!(["main", "desk-*"]));
        assert!(!desk["permissions"].as_array().unwrap().iter().any(|p| p == "allow-rxn-close-block"));
    }

    /// The commands the build makes permissions of are the ones the app has.
    #[test]
    fn build_rs_names_every_command() {
        let build = include_str!("../build.rs");
        for command in COMMANDS {
            assert!(build.contains(&format!("\"{command}\"")), "{command} has no permission in build.rs");
        }
    }

    /// The updater is off in every build until the operator signs: no updater artifacts, no updater config in the base.
    #[test]
    fn the_updater_waits_for_signing() {
        let conf = capability(include_str!("../tauri.conf.json"));
        assert_eq!(conf["bundle"]["createUpdaterArtifacts"], serde_json::json!(false));
        assert!(conf.get("plugins").is_none_or(|p| p.get("updater").is_none()));
        assert_eq!(conf["plugins"]["deep-link"]["desktop"]["schemes"], serde_json::json!([crate::wallet::SCHEME]));
        assert_eq!(conf["app"]["windows"], serde_json::json!([]), "windows are made by the shell, with the bridge");
        assert_eq!(conf["app"]["withGlobalTauri"], serde_json::json!(false));
    }
}
