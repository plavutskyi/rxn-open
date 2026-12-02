//! Native Rust proxy & custom RPC router for RXN Desktop (Pro Desk v2).
//!
//! Lets scalpers route Hyperliquid `/exchange` and `/info` requests through Direct, HTTP/HTTPS proxy,
//! SOCKS5 proxy (`ip:port:user:pass`), or custom Tokyo/regional RPC endpoints with persistent HTTP/2
//! connection pooling and `TCP_NODELAY`, plus real round-trip latency measurements.
//!
//! Security boundaries:
//! - Reachable from desk windows only (`Role::Main` / `Role::Desk(_)`), never from detached block windows.
//! - Custom endpoints accept `https://` / `wss://` with no embedded credentials only.
//! - Config is persisted atomically in `app_config_dir()/network.json`.

use crate::policy::Role;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Runtime, State};
use url::Url;

pub const FILE: &str = "network.json";
const DEFAULT_INFO_URL: &str = "https://api.hyperliquid.xyz/info";
const DEFAULT_EXCHANGE_URL: &str = "https://api.hyperliquid.xyz/exchange";
const RAW_LIMIT: usize = 16 * 1024;
const BODY_LIMIT: usize = 256 * 1024;
const PING_TIMEOUT: Duration = Duration::from_secs(6);
const EXCHANGE_TIMEOUT: Duration = Duration::from_secs(20);

/// Network route configuration shared with `apps/rxn/lib/workspace/network.ts`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetConfig {
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default)]
    pub host: String,
    #[serde(default)]
    pub port: Option<u16>,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub custom_info_url: String,
    #[serde(default)]
    pub custom_ws_url: String,
    #[serde(default)]
    pub custom_exchange_url: String,
}

fn default_mode() -> String {
    "direct".to_string()
}

impl Default for NetConfig {
    fn default() -> Self {
        Self {
            mode: default_mode(),
            host: String::new(),
            port: None,
            username: String::new(),
            password: String::new(),
            custom_info_url: String::new(),
            custom_ws_url: String::new(),
            custom_exchange_url: String::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PingResult {
    pub ok: bool,
    pub ms: Option<u64>,
    pub route: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExchangeReply {
    pub status: u16,
    pub body: String,
}

fn clean_host(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 255 {
        return String::new();
    }
    if trimmed.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-')) {
        trimmed.to_string()
    } else {
        String::new()
    }
}

fn clean_url(raw: &str, expected_scheme: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 512 {
        return String::new();
    }
    let Ok(parsed) = Url::parse(trimmed) else {
        return String::new();
    };
    if parsed.scheme() != expected_scheme
        || parsed.host_str().is_none()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
    {
        return String::new();
    }
    trimmed.to_string()
}

impl NetConfig {
    /// Sanitizes every field so untrusted JSON from storage or IPC can never inject bad schemes or control chars.
    pub fn clean(self) -> Self {
        let mode = match self.mode.as_str() {
            "http" | "socks5" | "custom" => self.mode,
            _ => "direct".to_string(),
        };
        let port = self.port.filter(|&p| p >= 1);
        let username: String = self.username.chars().filter(|c| !c.is_control()).take(128).collect();
        let password: String = self.password.chars().filter(|c| !c.is_control()).take(128).collect();
        Self {
            mode,
            host: clean_host(&self.host),
            port,
            username,
            password,
            custom_info_url: clean_url(&self.custom_info_url, "https"),
            custom_ws_url: clean_url(&self.custom_ws_url, "wss"),
            custom_exchange_url: clean_url(&self.custom_exchange_url, "https"),
        }
    }

    /// The proxy URL string for HTTP or SOCKS5 modes (`socks5h://` resolves DNS through the proxy for zero leak).
    pub fn proxy_url(&self) -> Result<Option<String>, String> {
        match self.mode.as_str() {
            "http" | "socks5" => {
                if self.host.is_empty() {
                    return Err("proxy host is empty".into());
                }
                let port = self.port.ok_or_else(|| "proxy port is missing".to_string())?;
                let scheme = if self.mode == "socks5" { "socks5h" } else { "http" };
                Ok(Some(format!("{scheme}://{}:{port}", self.host)))
            }
            _ => Ok(None),
        }
    }

    pub fn info_endpoint(&self) -> &str {
        if self.mode == "custom" && !self.custom_info_url.is_empty() {
            &self.custom_info_url
        } else {
            DEFAULT_INFO_URL
        }
    }

    pub fn exchange_endpoint(&self) -> &str {
        if self.mode == "custom" && !self.custom_exchange_url.is_empty() {
            &self.custom_exchange_url
        } else {
            DEFAULT_EXCHANGE_URL
        }
    }

    /// Resolves the target WebSocket URL when native Rust tunneling is active (`socks5`, `http`, or `custom` WS RPC).
    /// Returns `Ok(None)` in `direct` mode (or `custom` mode without a custom WS URL) so the page uses its own socket.
    pub fn ws_endpoint(&self, requested: &str) -> Result<Option<Url>, String> {
        let parsed = Url::parse(requested.trim()).map_err(|_| "invalid WebSocket URL".to_string())?;
        if parsed.scheme() != "wss" || !parsed.username().is_empty() || parsed.password().is_some() {
            return Err("WebSocket URL must use wss:// without credentials".into());
        }
        let host = parsed.host_str().unwrap_or("");
        let is_hl = matches!(host, "api.hyperliquid.xyz" | "api.hyperliquid-testnet.xyz");
        match self.mode.as_str() {
            "direct" => Ok(None),
            "custom" => {
                if self.custom_ws_url.is_empty() {
                    Ok(None)
                } else {
                    let target =
                        Url::parse(&self.custom_ws_url).map_err(|_| "invalid custom WebSocket URL".to_string())?;
                    if !is_hl && target.as_str() != parsed.as_str() {
                        return Err("WebSocket host is not allowed".into());
                    }
                    Ok(Some(target))
                }
            }
            "socks5" | "http" => {
                if !is_hl {
                    return Err("WebSocket host is not allowed".into());
                }
                let _ = self.proxy_url()?;
                Ok(Some(parsed))
            }
            _ => Ok(None),
        }
    }

    pub fn route_label(&self) -> String {
        match self.mode.as_str() {
            "socks5" => format!("socks5://{}:{}", self.host, self.port.unwrap_or(0)),
            "http" => format!("http://{}:{}", self.host, self.port.unwrap_or(0)),
            "custom" => Url::parse(self.exchange_endpoint())
                .ok()
                .and_then(|u| u.host_str().map(|h| format!("rpc:{h}")))
                .unwrap_or_else(|| "custom".into()),
            _ => "direct".into(),
        }
    }

    pub fn read(path: &Path) -> Self {
        let Ok(raw) = std::fs::read_to_string(path) else {
            return Self::default();
        };
        if raw.len() > RAW_LIMIT {
            return Self::default();
        }
        serde_json::from_str::<Self>(&raw).map(Self::clean).unwrap_or_default()
    }

    pub fn write(&self, path: &Path) -> std::io::Result<()> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let next = path.with_extension("json.next");
        let payload = serde_json::to_string_pretty(self).unwrap_or_else(|_| "{}".into());
        std::fs::write(&next, payload)?;
        std::fs::rename(&next, path)
    }
}

/// Builds a tuned `reqwest::Client` (`TCP_NODELAY`, persistent keep-alive pool, optional HTTP/SOCKS5 proxy).
pub fn build_client(cfg: &NetConfig, timeout: Duration) -> Result<reqwest::Client, String> {
    let mut builder = reqwest::Client::builder()
        .tcp_nodelay(true)
        .pool_idle_timeout(Duration::from_secs(90))
        .pool_max_idle_per_host(4)
        .timeout(timeout);
    if let Some(url) = cfg.proxy_url()? {
        let mut proxy = reqwest::Proxy::all(&url).map_err(|e| format!("invalid proxy: {e}"))?;
        if !cfg.username.is_empty() {
            proxy = proxy.basic_auth(&cfg.username, &cfg.password);
        }
        builder = builder.proxy(proxy);
    } else {
        builder = builder.no_proxy();
    }
    builder.build().map_err(|e| format!("http client error: {e}"))
}

struct RouterInner {
    config: NetConfig,
    client: Option<reqwest::Client>,
}

/// Shared Tauri state holding the active network route and its warm connection pool.
pub struct NetRouter {
    path: Option<PathBuf>,
    inner: Mutex<RouterInner>,
}

impl NetRouter {
    pub fn load(path: Option<PathBuf>) -> Self {
        let config = path.as_deref().map(NetConfig::read).unwrap_or_default();
        let client = build_client(&config, EXCHANGE_TIMEOUT).ok();
        Self { path, inner: Mutex::new(RouterInner { config, client }) }
    }

    pub fn get(&self) -> NetConfig {
        self.inner.lock().unwrap_or_else(|p| p.into_inner()).config.clone()
    }

    pub fn set(&self, next: NetConfig) -> Result<NetConfig, String> {
        let clean = next.clean();
        let client = build_client(&clean, EXCHANGE_TIMEOUT)?;
        if let Some(path) = &self.path {
            clean.write(path).map_err(|e| format!("could not save network config: {e}"))?;
        }
        let mut guard = self.inner.lock().unwrap_or_else(|p| p.into_inner());
        guard.config = clean.clone();
        guard.client = Some(client);
        Ok(clean)
    }

    fn exchange_handle(&self) -> Result<Option<(reqwest::Client, String)>, String> {
        let mut guard = self.inner.lock().unwrap_or_else(|p| p.into_inner());
        if guard.config.mode == "direct" {
            return Ok(None);
        }
        if guard.client.is_none() {
            guard.client = Some(build_client(&guard.config, EXCHANGE_TIMEOUT)?);
        }
        let client = guard.client.clone().ok_or_else(|| "client unavailable".to_string())?;
        let url = guard.config.exchange_endpoint().to_string();
        Ok(Some((client, url)))
    }

    fn info_handle(&self) -> Result<Option<(reqwest::Client, String)>, String> {
        let mut guard = self.inner.lock().unwrap_or_else(|p| p.into_inner());
        if guard.config.mode == "direct" {
            return Ok(None);
        }
        if guard.config.mode == "custom" && guard.config.custom_info_url.is_empty() {
            return Ok(None);
        }
        if guard.client.is_none() {
            guard.client = Some(build_client(&guard.config, EXCHANGE_TIMEOUT)?);
        }
        let client = guard.client.clone().ok_or_else(|| "client unavailable".to_string())?;
        let url = guard.config.info_endpoint().to_string();
        Ok(Some((client, url)))
    }
}

pub(crate) fn ensure_desk<R: Runtime>(webview: &tauri::Webview<R>) -> Result<(), String> {
    match Role::of(webview.window().label()) {
        Some(role) if role.signs() => Ok(()),
        _ => Err("network router is available in desk windows only".into()),
    }
}

#[tauri::command]
pub fn rxn_net_get<R: Runtime>(webview: tauri::Webview<R>, router: State<'_, NetRouter>) -> Result<NetConfig, String> {
    ensure_desk(&webview)?;
    Ok(router.get())
}

#[tauri::command]
pub fn rxn_net_set<R: Runtime>(
    webview: tauri::Webview<R>,
    router: State<'_, NetRouter>,
    ws: State<'_, crate::ws_proxy::WsHub>,
    config: NetConfig,
) -> Result<NetConfig, String> {
    ensure_desk(&webview)?;
    let saved = router.set(config)?;
    // Tear down existing tunneled WebSockets so every open desk/companion window reconnects over the new route at once.
    ws.close_all();
    Ok(saved)
}

#[tauri::command]
pub async fn rxn_net_ping<R: Runtime>(
    webview: tauri::Webview<R>,
    router: State<'_, NetRouter>,
    config: Option<NetConfig>,
) -> Result<PingResult, String> {
    ensure_desk(&webview)?;
    let cfg = config.map(NetConfig::clean).unwrap_or_else(|| router.get());
    let route = cfg.route_label();
    let client = match build_client(&cfg, PING_TIMEOUT) {
        Ok(c) => c,
        Err(error) => return Ok(PingResult { ok: false, ms: None, route, error: Some(error) }),
    };
    let url = cfg.info_endpoint().to_string();
    let start = Instant::now();
    let res = client.post(&url).header("content-type", "application/json").body(r#"{"type":"meta"}"#).send().await;
    match res {
        Ok(resp) => {
            let ok = resp.status().is_success();
            let ms = start.elapsed().as_millis() as u64;
            let error = if ok { None } else { Some(format!("HTTP {}", resp.status().as_u16())) };
            Ok(PingResult { ok, ms: Some(ms), route, error })
        }
        Err(err) => Ok(PingResult { ok: false, ms: None, route, error: Some(err.to_string()) }),
    }
}

#[tauri::command]
pub async fn rxn_net_exchange<R: Runtime>(
    webview: tauri::Webview<R>,
    router: State<'_, NetRouter>,
    body: String,
) -> Result<Option<ExchangeReply>, String> {
    ensure_desk(&webview)?;
    if body.len() > BODY_LIMIT {
        return Err("exchange payload too large".into());
    }
    let Some((client, url)) = router.exchange_handle()? else {
        return Ok(None);
    };
    let resp = client
        .post(&url)
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| format!("network error: {e}"))?;
    let status = resp.status().as_u16();
    let text = resp.text().await.map_err(|e| format!("body read error: {e}"))?;
    Ok(Some(ExchangeReply { status, body: text }))
}

#[tauri::command]
pub async fn rxn_net_info<R: Runtime>(
    webview: tauri::Webview<R>,
    router: State<'_, NetRouter>,
    body: String,
) -> Result<Option<ExchangeReply>, String> {
    ensure_desk(&webview)?;
    if body.len() > BODY_LIMIT {
        return Err("info payload too large".into());
    }
    let Some((client, url)) = router.info_handle()? else {
        return Ok(None);
    };
    let resp = client
        .post(&url)
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| format!("network error: {e}"))?;
    let status = resp.status().as_u16();
    let text = resp.text().await.map_err(|e| format!("body read error: {e}"))?;
    Ok(Some(ExchangeReply { status, body: text }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_drops_bad_schemes_hosts_and_credentials() {
        let dirty = NetConfig {
            mode: "socks5".into(),
            host: " 45.12.88.10 ".into(),
            port: Some(1080),
            username: "u\n1".into(),
            password: "p\r2".into(),
            custom_info_url: "http://evil.com/info".into(),
            custom_ws_url: "ws://evil.com/ws".into(),
            custom_exchange_url: "https://user:pass@evil.com/exchange".into(),
        };
        let clean = dirty.clean();
        assert_eq!(clean.mode, "socks5");
        assert_eq!(clean.host, "45.12.88.10");
        assert_eq!(clean.port, Some(1080));
        assert_eq!(clean.username, "u1");
        assert_eq!(clean.password, "p2");
        assert_eq!(clean.custom_info_url, "");
        assert_eq!(clean.custom_ws_url, "");
        assert_eq!(clean.custom_exchange_url, "");
        assert_eq!(clean.proxy_url().unwrap().as_deref(), Some("socks5h://45.12.88.10:1080"));
    }

    #[test]
    fn custom_https_endpoints_are_accepted_and_persisted() {
        let cfg = NetConfig {
            mode: "custom".into(),
            custom_info_url: "https://tokyo.example.com/info".into(),
            custom_ws_url: "wss://tokyo.example.com/ws".into(),
            custom_exchange_url: "https://tokyo.example.com/exchange".into(),
            ..Default::default()
        }
        .clean();
        assert_eq!(cfg.info_endpoint(), "https://tokyo.example.com/info");
        assert_eq!(cfg.exchange_endpoint(), "https://tokyo.example.com/exchange");
        assert_eq!(cfg.route_label(), "rpc:tokyo.example.com");

        let dir = std::env::temp_dir().join(format!("rxn-net-{}", std::process::id()));
        let path = dir.join(FILE);
        cfg.write(&path).unwrap();
        assert_eq!(NetConfig::read(&path), cfg);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn invalid_mode_falls_back_to_direct_and_builds_client() {
        let cfg = NetConfig { mode: "ftp".into(), ..Default::default() }.clean();
        assert_eq!(cfg.mode, "direct");
        assert!(cfg.proxy_url().unwrap().is_none());
        assert!(build_client(&cfg, PING_TIMEOUT).is_ok());
    }
}
