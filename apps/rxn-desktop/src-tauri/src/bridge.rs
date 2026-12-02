//! The script every window of the app runs before the page's own: `bridge/bridge.js`, called with what this window is.

use crate::config::{platform, Site};
use crate::policy::Role;
use serde::Serialize;

const BRIDGE: &str = include_str!("../../bridge/bridge.js");

/// What the bridge is told about its window.
#[derive(Serialize, Debug, PartialEq)]
pub struct Config<'a> {
    pub v: u8,
    /// The only origin the bridge acts on; on any other page it does nothing.
    pub origin: &'a str,
    pub role: &'static str,
    /// The first desk: closing it with a bot driven takes every window off the screen; another desk closes.
    pub first: bool,
    /// The block a block's window shows, for its name.
    pub block: Option<&'a str>,
    /// The OS key store is handed to the page: build flag `os-vault` with a store that opened, desk windows only.
    pub vault: bool,
    pub version: &'static str,
    pub platform: &'static str,
}

pub fn config<'a>(site: &'a Site, role: &'a Role, vault_ready: bool) -> Config<'a> {
    Config {
        v: 1,
        origin: &site.origin,
        role: if role.signs() { "desk" } else { "block" },
        first: *role == Role::Main,
        block: match role {
            Role::Block(id) => Some(id.as_str()),
            _ => None,
        },
        vault: vault_ready && role.signs(),
        version: env!("CARGO_PKG_VERSION"),
        platform: platform(),
    }
}

/// The script for a window: the bridge, called with its config and the window.
pub fn script(site: &Site, role: &Role, vault_ready: bool) -> String {
    let config = serde_json::to_string(&config(site, role, vault_ready)).expect("the bridge's config is plain data");
    format!("{}({config}, window);", BRIDGE.trim_end().trim_end_matches(';'))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::RELEASE_START;

    #[test]
    fn the_script_calls_the_bridge_with_its_window() {
        let site = Site::parse(RELEASE_START, false).unwrap();
        let script = script(&site, &Role::Block("book".into()), true);
        assert!(script.starts_with("/*"));
        assert!(script.contains("(function rxnDesktopBridge(config, root)"));
        assert!(script.ends_with(
            r#"({"v":1,"origin":"https://rxn.gg","role":"block","first":false,"block":"book","vault":false,"version":"0.2.0","platform":"linux"}, window);"#
                .replace("linux", platform())
                .as_str()
        ));
    }

    #[test]
    fn the_vault_reaches_desk_windows_only_and_only_when_it_opened() {
        let site = Site::parse(RELEASE_START, false).unwrap();
        assert!(config(&site, &Role::Main, true).vault);
        assert!(config(&site, &Role::Desk(2), true).vault);
        assert!(!config(&site, &Role::Main, false).vault, "no store, no vault: the page keeps its key as in a browser");
        assert!(!config(&site, &Role::Block("ticket".into()), true).vault, "a block's window never keeps the key");
        assert_eq!(config(&site, &Role::Main, false).role, "desk");
    }

    #[test]
    fn only_the_first_desk_keeps_the_bots_with_its_window_closed() {
        let site = Site::parse(RELEASE_START, false).unwrap();
        assert!(
            config(&site, &Role::Main, true).first,
            "closing it takes every window off the screen while a bot is driven"
        );
        assert!(!config(&site, &Role::Desk(2), true).first, "another desk closes for real: its bots stop with it");
        assert!(!config(&site, &Role::Block("book".into()), true).first);
    }
}
