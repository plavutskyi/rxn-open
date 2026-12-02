//! What the shell opens and what it was built with.
//!
//! A release build always opens `https://rxn.gg/trade`: the address is part of the binary, never read from the
//! environment, so a copy of the app cannot be pointed at another site that would then talk to the shell. A debug
//! build may open a local RXN (`RXN_DESKTOP_START=http://localhost:3601/trade`) for development.

use url::Url;

/// The scalper desk on rxn.gg — what every release build opens (Focus Mode + 1-click access to all RXN sections).
pub const RELEASE_START: &str = "https://rxn.gg/desk?desktop=1";

/// The site the shell's windows show: where they start, and the one origin they may load and that may talk to the shell.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Site {
    pub start: Url,
    pub origin: String,
}

impl Site {
    /// An address the shell can open: `https` with a host and no credentials; `http` only to this machine, and only
    /// where `allow_local` (debug builds).
    pub fn parse(raw: &str, allow_local: bool) -> Result<Site, String> {
        let start = Url::parse(raw.trim()).map_err(|error| format!("not an address: {error}"))?;
        let host = start.host_str().ok_or("an address without a host")?;
        let local = matches!(host, "localhost" | "127.0.0.1" | "[::1]");
        match start.scheme() {
            "https" => {}
            "http" if allow_local && local => {}
            other => return Err(format!("the shell opens https only, not {other}")),
        }
        if !start.username().is_empty() || start.password().is_some() {
            return Err("an address with credentials".into());
        }
        let origin = start.origin().ascii_serialization();
        Ok(Site { start, origin })
    }

    /// Whether an address is on this site (same scheme, host and port).
    pub fn owns(&self, url: &Url) -> bool {
        url.origin().ascii_serialization() == self.origin
    }

    /// A path and query on this site, or None for anything that leaves it.
    pub fn at(&self, path_and_query: &str) -> Option<Url> {
        if !path_and_query.starts_with('/') || path_and_query.starts_with("//") {
            return None;
        }
        let url = self.start.join(path_and_query).ok()?;
        self.owns(&url).then_some(url)
    }

    /// The `remote.urls` pattern Tauri's capabilities take for this site (a debug build on a local RXN).
    #[cfg_attr(not(debug_assertions), allow(dead_code))]
    pub fn pattern(&self) -> String {
        format!("{}/*", self.origin)
    }
}

/// The site of this build.
pub fn site() -> Site {
    #[cfg(debug_assertions)]
    if let Ok(raw) = std::env::var("RXN_DESKTOP_START") {
        match Site::parse(&raw, true) {
            Ok(site) => return site,
            Err(error) => eprintln!("RXN_DESKTOP_START ignored: {error}"),
        }
    }
    Site::parse(RELEASE_START, false).expect("the release address is valid")
}

/// The system, as the page is told it: `macos`, `windows` or `linux`.
pub fn platform() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else {
        "linux"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_opens_rxn_gg() {
        let site = Site::parse(RELEASE_START, false).unwrap();
        assert_eq!(site.origin, "https://rxn.gg");
        assert_eq!(site.start.path(), "/desk");
        assert_eq!(site.start.query(), Some("desktop=1"));
        assert_eq!(site.pattern(), "https://rxn.gg/*");
    }

    #[test]
    fn only_https_and_local_http_in_debug() {
        assert!(Site::parse("http://rxn.gg/trade", false).is_err());
        assert!(Site::parse("http://rxn.gg/trade", true).is_err(), "http only to this machine");
        assert!(Site::parse("http://localhost:3601/trade", false).is_err(), "no local http in a release");
        assert_eq!(Site::parse("http://localhost:3601/trade", true).unwrap().origin, "http://localhost:3601");
        assert!(Site::parse("file:///etc/passwd", true).is_err());
        assert!(Site::parse("javascript:alert(1)", true).is_err());
        assert!(Site::parse("https://user:pass@rxn.gg/trade", false).is_err());
        assert!(Site::parse("not an address", false).is_err());
    }

    #[test]
    fn owns_only_the_same_origin() {
        let site = Site::parse(RELEASE_START, false).unwrap();
        assert!(site.owns(&Url::parse("https://rxn.gg/window?id=book&market=BTC").unwrap()));
        assert!(!site.owns(&Url::parse("https://rxn.gg.evil.com/trade").unwrap()));
        assert!(!site.owns(&Url::parse("http://rxn.gg/trade").unwrap()));
        assert!(!site.owns(&Url::parse("https://app.hyperliquid.xyz/trade").unwrap()));
        assert!(!site.owns(&Url::parse("https://rxn.gg:8443/trade").unwrap()));
    }

    #[test]
    fn at_stays_on_the_site() {
        let site = Site::parse(RELEASE_START, false).unwrap();
        assert_eq!(site.at("/trade?market=ETH").unwrap().as_str(), "https://rxn.gg/trade?market=ETH");
        assert!(site.at("//evil.com/x").is_none());
        assert!(site.at("https://evil.com/x").is_none());
        assert!(site.at("trade").is_none());
    }
}
