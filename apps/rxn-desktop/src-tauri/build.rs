fn main() {
    // The bots with the terminal closed: the `bots-away` feature, or `RXN_BOTS_AWAY=on` as the site is built
    // with it. Only such a build keeps a hidden window's clock awake (`BROWSER_ARGS` in `src/windows.rs`).
    println!("cargo::rustc-check-cfg=cfg(rxn_bots_away)");
    println!("cargo::rerun-if-env-changed=RXN_BOTS_AWAY");
    if std::env::var_os("CARGO_FEATURE_BOTS_AWAY").is_some() || std::env::var("RXN_BOTS_AWAY").is_ok_and(|v| v == "on")
    {
        println!("cargo::rustc-cfg=rxn_bots_away");
    }
    // Each command of the app gets its own permission (`allow-rxn-notify` …): nothing is reachable from a page
    // unless `capabilities/` grants it, and the capabilities grant only rxn.gg.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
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
    ])))
    .expect("tauri-build failed");
}
