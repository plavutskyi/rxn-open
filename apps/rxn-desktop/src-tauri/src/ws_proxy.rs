//! Native Rust WebSocket proxy tunnel for RXN Desktop v0.2.0.
//!
//! Routes Hyperliquid market-data WebSockets (`l2Book`, `trades`, `candle`, `bbo`, `activeAssetCtx`) and Write-WS
//! order sockets through the configured SOCKS5 (`socks5h` with remote DNS resolution & optional user/pass auth),
//! HTTP CONNECT proxy (with optional Basic auth), or Custom Tokyo `wss://` RPC endpoint with `TCP_NODELAY`.
//!
//! Security boundaries:
//! - Desk windows only (`Role::Main` / `Role::Desk(_)`), enforced via `proxy::ensure_desk`.
//! - Strict target allowlist (`api.hyperliquid.xyz`, `api.hyperliquid-testnet.xyz`, or the sanitized `custom_ws_url`).
//! - Each socket is owned by its opening window label; closing or reloading the window tears down every upstream socket.

use crate::proxy::{ensure_desk, NetConfig, NetRouter};
use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Manager, Runtime, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::protocol::Message;
use tokio_tungstenite::{client_async_tls_with_config, Connector};
use url::Url;

/// DOM CustomEvent dispatched to the owning desk window for every native WebSocket lifecycle/message frame.
pub const WS_EVENT: &str = "rxn-desktop-ws";
const MAX_SOCKETS: usize = 16;
const OUTBOUND_QUEUE: usize = 128;
const FRAME_LIMIT: usize = 512 * 1024;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(12);
const HANDSHAKE_LIMIT: usize = 8 * 1024;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsOpenReply {
    pub id: u64,
    pub route: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum WsEvent {
    Open { id: u64, route: String },
    Message { id: u64, data: String },
    Error { id: u64, message: String },
    Close { id: u64, code: u16, reason: String },
}

/// Serializes a `WsEvent` into a self-contained CustomEvent dispatch line safe for `WebviewWindow::eval`.
pub fn event_script(event: &WsEvent) -> String {
    let json = serde_json::to_string(event)
        .unwrap_or_else(|_| "{}".into())
        .replace('\u{2028}', "\\u2028")
        .replace('\u{2029}', "\\u2029");
    format!("window.dispatchEvent(new CustomEvent('{WS_EVENT}',{{detail:{json}}}))")
}

struct SocketSlot {
    window: String,
    tx: mpsc::Sender<String>,
    handle: tauri::async_runtime::JoinHandle<()>,
}

/// Shared Tauri state tracking every active Rust-tunneled WebSocket across desk windows.
#[derive(Default)]
pub struct WsHub {
    seq: AtomicU64,
    slots: Mutex<HashMap<u64, SocketSlot>>,
}

impl WsHub {
    fn next_id(&self) -> u64 {
        self.seq.fetch_add(1, Ordering::Relaxed) + 1
    }

    fn insert(&self, id: u64, slot: SocketSlot) -> Result<(), String> {
        let mut guard = self.slots.lock().unwrap_or_else(|p| p.into_inner());
        if guard.len() >= MAX_SOCKETS {
            slot.handle.abort();
            return Err("too many open tunneled sockets".into());
        }
        guard.insert(id, slot);
        Ok(())
    }

    fn sender_for(&self, id: u64, window: &str) -> Result<mpsc::Sender<String>, String> {
        let guard = self.slots.lock().unwrap_or_else(|p| p.into_inner());
        let slot = guard.get(&id).ok_or_else(|| "socket is not open".to_string())?;
        if slot.window != window {
            return Err("socket belongs to another window".into());
        }
        Ok(slot.tx.clone())
    }

    fn remove_if_owner(&self, id: u64, window: &str) -> bool {
        let mut guard = self.slots.lock().unwrap_or_else(|p| p.into_inner());
        match guard.get(&id) {
            Some(slot) if slot.window == window => {
                if let Some(removed) = guard.remove(&id) {
                    removed.handle.abort();
                }
                true
            }
            _ => false,
        }
    }

    fn remove(&self, id: u64) {
        self.slots.lock().unwrap_or_else(|p| p.into_inner()).remove(&id);
    }

    /// Tears down every socket owned by `window` (when that desk window closes or reloads).
    pub fn close_window(&self, window: &str) {
        let mut guard = self.slots.lock().unwrap_or_else(|p| p.into_inner());
        let ids: Vec<u64> = guard.iter().filter(|(_, s)| s.window == window).map(|(&id, _)| id).collect();
        for id in ids {
            if let Some(slot) = guard.remove(&id) {
                slot.handle.abort();
            }
        }
    }

    /// Tears down every active tunneled socket (when the user switches network proxy/RPC routes).
    pub fn close_all(&self) {
        let mut guard = self.slots.lock().unwrap_or_else(|p| p.into_inner());
        for (_, slot) in guard.drain() {
            slot.handle.abort();
        }
    }
}

fn tls_config() -> Result<Arc<rustls::ClientConfig>, String> {
    static TLS: OnceLock<Result<Arc<rustls::ClientConfig>, String>> = OnceLock::new();
    TLS.get_or_init(|| {
        let mut roots = rustls::RootCertStore::empty();
        let loaded = rustls_native_certs::load_native_certs();
        for cert in loaded.certs {
            let _ = roots.add(cert);
        }
        if roots.is_empty() {
            return Err("no system root certificates available".into());
        }
        let provider = Arc::new(rustls::crypto::ring::default_provider());
        let cfg = rustls::ClientConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()
            .map_err(|e| format!("tls protocol config error: {e}"))?
            .with_root_certificates(roots)
            .with_no_client_auth();
        Ok(Arc::new(cfg))
    })
    .clone()
}

/// Connects a TCP stream directly to `target_host:target_port` with `TCP_NODELAY`.
async fn connect_tcp_direct(target_host: &str, target_port: u16) -> Result<TcpStream, String> {
    let stream = TcpStream::connect((target_host, target_port)).await.map_err(|e| format!("tcp connect error: {e}"))?;
    let _ = stream.set_nodelay(true);
    Ok(stream)
}

/// Performs RFC 1928 + RFC 1929 SOCKS5h (`ATYP=0x03`, remote DNS resolution at the proxy) TCP tunnel setup.
pub(crate) async fn connect_socks5(
    proxy_host: &str,
    proxy_port: u16,
    user: &str,
    pass: &str,
    target_host: &str,
    target_port: u16,
) -> Result<TcpStream, String> {
    let host_bytes = target_host.as_bytes();
    if host_bytes.is_empty() || host_bytes.len() > 255 {
        return Err("target host length invalid for SOCKS5".into());
    }
    let user_bytes = user.as_bytes();
    let pass_bytes = pass.as_bytes();
    if user_bytes.len() > 255 || pass_bytes.len() > 255 {
        return Err("SOCKS5 credentials too long".into());
    }

    let mut stream = connect_tcp_direct(proxy_host, proxy_port).await?;

    // 1. Greeting: offer NoAuth (0x00) and Username/Password (0x02) when credentials are configured.
    let has_auth = !user_bytes.is_empty() || !pass_bytes.is_empty();
    if has_auth {
        stream.write_all(&[0x05, 0x02, 0x00, 0x02]).await.map_err(|e| format!("socks5 greeting write: {e}"))?;
    } else {
        stream.write_all(&[0x05, 0x01, 0x00]).await.map_err(|e| format!("socks5 greeting write: {e}"))?;
    }
    let mut choice = [0u8; 2];
    stream.read_exact(&mut choice).await.map_err(|e| format!("socks5 greeting read: {e}"))?;
    if choice[0] != 0x05 {
        return Err(format!("unexpected SOCKS version: {}", choice[0]));
    }
    match choice[1] {
        0x00 => {}
        0x02 => {
            if !has_auth {
                return Err("SOCKS5 proxy requires username/password".into());
            }
            let mut auth = Vec::with_capacity(3 + user_bytes.len() + pass_bytes.len());
            auth.push(0x01);
            auth.push(user_bytes.len() as u8);
            auth.extend_from_slice(user_bytes);
            auth.push(pass_bytes.len() as u8);
            auth.extend_from_slice(pass_bytes);
            stream.write_all(&auth).await.map_err(|e| format!("socks5 auth write: {e}"))?;
            let mut resp = [0u8; 2];
            stream.read_exact(&mut resp).await.map_err(|e| format!("socks5 auth read: {e}"))?;
            if resp[1] != 0x00 {
                return Err("SOCKS5 authentication failed".into());
            }
        }
        0xff => return Err("SOCKS5 proxy accepted no auth method".into()),
        other => return Err(format!("unsupported SOCKS5 auth method: {other}")),
    }

    // 2. CONNECT command with domain name (0x03) so DNS resolves at the proxy node.
    let mut req = Vec::with_capacity(7 + host_bytes.len());
    req.extend_from_slice(&[0x05, 0x01, 0x00, 0x03, host_bytes.len() as u8]);
    req.extend_from_slice(host_bytes);
    req.extend_from_slice(&target_port.to_be_bytes());
    stream.write_all(&req).await.map_err(|e| format!("socks5 connect write: {e}"))?;

    let mut head = [0u8; 4];
    stream.read_exact(&mut head).await.map_err(|e| format!("socks5 connect read: {e}"))?;
    if head[0] != 0x05 {
        return Err("invalid SOCKS5 connect reply".into());
    }
    if head[1] != 0x00 {
        return Err(format!("SOCKS5 connect refused (code 0x{:02x})", head[1]));
    }
    match head[3] {
        0x01 => {
            let mut rest = [0u8; 6];
            stream.read_exact(&mut rest).await.map_err(|e| format!("socks5 ipv4 drain: {e}"))?;
        }
        0x03 => {
            let mut len = [0u8; 1];
            stream.read_exact(&mut len).await.map_err(|e| format!("socks5 domain len: {e}"))?;
            let mut rest = vec![0u8; len[0] as usize + 2];
            stream.read_exact(&mut rest).await.map_err(|e| format!("socks5 domain drain: {e}"))?;
        }
        0x04 => {
            let mut rest = [0u8; 18];
            stream.read_exact(&mut rest).await.map_err(|e| format!("socks5 ipv6 drain: {e}"))?;
        }
        other => return Err(format!("unknown SOCKS5 bound address type: {other}")),
    }
    Ok(stream)
}

/// Performs RFC 7231 HTTP `CONNECT` proxy tunnel setup with optional Basic auth.
pub(crate) async fn connect_http_proxy(
    proxy_host: &str,
    proxy_port: u16,
    user: &str,
    pass: &str,
    target_host: &str,
    target_port: u16,
) -> Result<TcpStream, String> {
    let mut stream = connect_tcp_direct(proxy_host, proxy_port).await?;
    let mut req = format!("CONNECT {target_host}:{target_port} HTTP/1.1\r\nHost: {target_host}:{target_port}\r\n");
    if !user.is_empty() || !pass.is_empty() {
        let token = base64::engine::general_purpose::STANDARD.encode(format!("{user}:{pass}"));
        req.push_str(&format!("Proxy-Authorization: Basic {token}\r\n"));
    }
    req.push_str("\r\n");
    stream.write_all(req.as_bytes()).await.map_err(|e| format!("http proxy write: {e}"))?;

    // Read headers one byte at a time so we never consume the TLS handshake bytes that immediately follow `\r\n\r\n`.
    let mut buf = Vec::with_capacity(256);
    let mut byte = [0u8; 1];
    loop {
        stream.read_exact(&mut byte).await.map_err(|e| format!("http proxy read: {e}"))?;
        buf.push(byte[0]);
        if buf.ends_with(b"\r\n\r\n") {
            break;
        }
        if buf.len() >= HANDSHAKE_LIMIT {
            return Err("http proxy response header too large".into());
        }
    }
    let header = std::str::from_utf8(&buf).map_err(|_| "http proxy returned non-utf8 header".to_string())?;
    let status_line = header.lines().next().unwrap_or("");
    let ok = status_line.split_whitespace().nth(1).is_some_and(|code| code == "200");
    if !ok {
        return Err(format!("http proxy rejected CONNECT: {status_line}"));
    }
    Ok(stream)
}

async fn open_tunneled_tcp(cfg: &NetConfig, target: &Url) -> Result<TcpStream, String> {
    let target_host = target.host_str().ok_or_else(|| "missing WebSocket host".to_string())?;
    let target_port = target.port_or_known_default().unwrap_or(443);
    match cfg.mode.as_str() {
        "socks5" => {
            let port = cfg.port.ok_or_else(|| "proxy port is missing".to_string())?;
            connect_socks5(&cfg.host, port, &cfg.username, &cfg.password, target_host, target_port).await
        }
        "http" => {
            let port = cfg.port.ok_or_else(|| "proxy port is missing".to_string())?;
            connect_http_proxy(&cfg.host, port, &cfg.username, &cfg.password, target_host, target_port).await
        }
        _ => connect_tcp_direct(target_host, target_port).await,
    }
}

fn dispatch<R: Runtime>(app: &AppHandle<R>, window: &str, event: &WsEvent) -> bool {
    let Some(win) = app.get_webview_window(window) else {
        return false;
    };
    win.eval(event_script(event)).is_ok()
}

async fn run_socket<R: Runtime>(
    app: AppHandle<R>,
    window: String,
    id: u64,
    cfg: NetConfig,
    target: Url,
    route: String,
    mut rx: mpsc::Receiver<String>,
) {
    let tls = match tls_config() {
        Ok(t) => t,
        Err(message) => {
            dispatch(&app, &window, &WsEvent::Error { id, message });
            dispatch(&app, &window, &WsEvent::Close { id, code: 1006, reason: "tls config error".into() });
            app.state::<WsHub>().remove(id);
            return;
        }
    };

    let connect = async {
        let tcp = open_tunneled_tcp(&cfg, &target).await?;
        let (ws, _) = client_async_tls_with_config(target.as_str(), tcp, None, Some(Connector::Rustls(tls)))
            .await
            .map_err(|e| format!("websocket handshake error: {e}"))?;
        Ok::<_, String>(ws)
    };

    let ws_stream = match tokio::time::timeout(CONNECT_TIMEOUT, connect).await {
        Ok(Ok(ws)) => ws,
        Ok(Err(message)) => {
            dispatch(&app, &window, &WsEvent::Error { id, message: message.clone() });
            dispatch(&app, &window, &WsEvent::Close { id, code: 1006, reason: message });
            app.state::<WsHub>().remove(id);
            return;
        }
        Err(_) => {
            let reason = "websocket connect timeout".to_string();
            dispatch(&app, &window, &WsEvent::Error { id, message: reason.clone() });
            dispatch(&app, &window, &WsEvent::Close { id, code: 1006, reason });
            app.state::<WsHub>().remove(id);
            return;
        }
    };

    if !dispatch(&app, &window, &WsEvent::Open { id, route }) {
        app.state::<WsHub>().remove(id);
        return;
    }

    let (mut write, mut read) = ws_stream.split();
    let mut close_code: u16 = 1000;
    let mut close_reason = String::new();

    loop {
        tokio::select! {
            outgoing = rx.recv() => {
                match outgoing {
                    Some(text) => {
                        if write.send(Message::Text(text.into())).await.is_err() {
                            close_code = 1006;
                            close_reason = "write failed".into();
                            break;
                        }
                    }
                    None => {
                        let _ = write.send(Message::Close(None)).await;
                        break;
                    }
                }
            }
            incoming = read.next() => {
                match incoming {
                    Some(Ok(Message::Text(txt))) => {
                        if !dispatch(&app, &window, &WsEvent::Message { id, data: txt.to_string() }) {
                            break;
                        }
                    }
                    Some(Ok(Message::Ping(payload))) => {
                        if write.send(Message::Pong(payload)).await.is_err() {
                            close_code = 1006;
                            break;
                        }
                    }
                    Some(Ok(Message::Close(frame))) => {
                        if let Some(f) = frame {
                            close_code = u16::from(f.code);
                            close_reason = f.reason.to_string();
                        }
                        break;
                    }
                    Some(Ok(_)) => {}
                    Some(Err(err)) => {
                        close_code = 1006;
                        close_reason = err.to_string();
                        dispatch(&app, &window, &WsEvent::Error { id, message: close_reason.clone() });
                        break;
                    }
                    None => {
                        close_code = 1006;
                        break;
                    }
                }
            }
        }
    }

    app.state::<WsHub>().remove(id);
    let _ = dispatch(&app, &window, &WsEvent::Close { id, code: close_code, reason: close_reason });
}

#[tauri::command]
pub fn rxn_net_ws_open<R: Runtime>(
    app: AppHandle<R>,
    webview: tauri::Webview<R>,
    router: State<'_, NetRouter>,
    hub: State<'_, WsHub>,
    url: String,
) -> Result<Option<WsOpenReply>, String> {
    ensure_desk(&webview)?;
    let cfg = router.get();
    let Some(target) = cfg.ws_endpoint(&url)? else {
        return Ok(None);
    };
    let route = cfg.route_label();
    let id = hub.next_id();
    let window = webview.window().label().to_string();
    let (tx, rx) = mpsc::channel::<String>(OUTBOUND_QUEUE);
    let task_route = route.clone();
    let handle = tauri::async_runtime::spawn(run_socket(app, window.clone(), id, cfg, target, task_route, rx));
    hub.insert(id, SocketSlot { window, tx, handle })?;
    Ok(Some(WsOpenReply { id, route }))
}

#[tauri::command]
pub fn rxn_net_ws_send<R: Runtime>(
    webview: tauri::Webview<R>,
    hub: State<'_, WsHub>,
    id: u64,
    data: String,
) -> Result<(), String> {
    ensure_desk(&webview)?;
    if data.len() > FRAME_LIMIT {
        return Err("websocket frame too large".into());
    }
    let tx = hub.sender_for(id, webview.window().label())?;
    tx.try_send(data).map_err(|_| "websocket send queue full or closed".to_string())
}

#[tauri::command]
pub fn rxn_net_ws_close<R: Runtime>(webview: tauri::Webview<R>, hub: State<'_, WsHub>, id: u64) -> Result<(), String> {
    ensure_desk(&webview)?;
    hub.remove_if_owner(id, webview.window().label());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    #[test]
    fn ws_endpoint_respects_mode_and_host_allowlist() {
        let direct = NetConfig::default();
        assert_eq!(direct.ws_endpoint("wss://api.hyperliquid.xyz/ws").unwrap(), None);

        let socks =
            NetConfig { mode: "socks5".into(), host: "45.12.88.10".into(), port: Some(1080), ..Default::default() }
                .clean();
        assert_eq!(
            socks.ws_endpoint("wss://api.hyperliquid.xyz/ws").unwrap().unwrap().as_str(),
            "wss://api.hyperliquid.xyz/ws"
        );
        assert!(socks.ws_endpoint("wss://evil.example.com/ws").is_err(), "third-party WS hosts are blocked");
        assert!(socks.ws_endpoint("ws://api.hyperliquid.xyz/ws").is_err(), "plaintext ws:// is blocked");

        let custom = NetConfig {
            mode: "custom".into(),
            custom_ws_url: "wss://tokyo.example.com/ws".into(),
            ..Default::default()
        }
        .clean();
        assert_eq!(
            custom.ws_endpoint("wss://api.hyperliquid.xyz/ws").unwrap().unwrap().as_str(),
            "wss://tokyo.example.com/ws"
        );
        let custom_http_only = NetConfig {
            mode: "custom".into(),
            custom_exchange_url: "https://tokyo.example.com/exchange".into(),
            ..Default::default()
        }
        .clean();
        assert_eq!(custom_http_only.ws_endpoint("wss://api.hyperliquid.xyz/ws").unwrap(), None);
    }

    #[test]
    fn event_script_escapes_unicode_line_separators() {
        let script = event_script(&WsEvent::Message { id: 7, data: "a\u{2028}b\u{2029}c".into() });
        assert!(script.starts_with("window.dispatchEvent(new CustomEvent('rxn-desktop-ws',{detail:"));
        assert!(!script.contains('\u{2028}'));
        assert!(!script.contains('\u{2029}'));
        assert!(script.contains("\\u2028"));
        assert!(script.contains("\\u2029"));
    }

    #[test]
    fn socks5_with_user_pass_auth_tunnels_target_domain() {
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        rt.block_on(async {
            let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
            let port = listener.local_addr().unwrap().port();
            let server = tokio::spawn(async move {
                let (mut s, _) = listener.accept().await.unwrap();
                let mut g = [0u8; 4];
                s.read_exact(&mut g).await.unwrap();
                assert_eq!(g, [0x05, 0x02, 0x00, 0x02]);
                s.write_all(&[0x05, 0x02]).await.unwrap();

                let mut auth_head = [0u8; 2];
                s.read_exact(&mut auth_head).await.unwrap();
                assert_eq!(auth_head[0], 0x01);
                let mut u = vec![0u8; auth_head[1] as usize];
                s.read_exact(&mut u).await.unwrap();
                let mut plen = [0u8; 1];
                s.read_exact(&mut plen).await.unwrap();
                let mut p = vec![0u8; plen[0] as usize];
                s.read_exact(&mut p).await.unwrap();
                assert_eq!(u, b"alice");
                assert_eq!(p, b"secret");
                s.write_all(&[0x01, 0x00]).await.unwrap();

                let mut req_head = [0u8; 5];
                s.read_exact(&mut req_head).await.unwrap();
                assert_eq!(&req_head[..4], &[0x05, 0x01, 0x00, 0x03]);
                let mut domain = vec![0u8; req_head[4] as usize];
                s.read_exact(&mut domain).await.unwrap();
                let mut tport = [0u8; 2];
                s.read_exact(&mut tport).await.unwrap();
                assert_eq!(domain, b"api.hyperliquid.xyz");
                assert_eq!(u16::from_be_bytes(tport), 443);

                s.write_all(&[0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0, 0]).await.unwrap();
                s.write_all(b"HELLO").await.unwrap();
            });

            let mut client =
                connect_socks5("127.0.0.1", port, "alice", "secret", "api.hyperliquid.xyz", 443).await.unwrap();
            let mut hello = [0u8; 5];
            client.read_exact(&mut hello).await.unwrap();
            assert_eq!(&hello, b"HELLO");
            server.await.unwrap();
        });
    }

    #[test]
    fn http_connect_proxy_sends_basic_auth_and_preserves_stream_bytes() {
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        rt.block_on(async {
            let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
            let port = listener.local_addr().unwrap().port();
            let server = tokio::spawn(async move {
                let (mut s, _) = listener.accept().await.unwrap();
                let mut buf = Vec::new();
                let mut b = [0u8; 1];
                while !buf.ends_with(b"\r\n\r\n") {
                    s.read_exact(&mut b).await.unwrap();
                    buf.push(b[0]);
                }
                let text = String::from_utf8(buf).unwrap();
                assert!(text.starts_with("CONNECT api.hyperliquid.xyz:443 HTTP/1.1\r\n"));
                let expected = base64::engine::general_purpose::STANDARD.encode("bob:pw");
                assert!(text.contains(&format!("Proxy-Authorization: Basic {expected}\r\n")));
                s.write_all(b"HTTP/1.1 200 Connection Established\r\n\r\nTLSBYTES").await.unwrap();
            });

            let mut client =
                connect_http_proxy("127.0.0.1", port, "bob", "pw", "api.hyperliquid.xyz", 443).await.unwrap();
            let mut next = [0u8; 8];
            client.read_exact(&mut next).await.unwrap();
            assert_eq!(&next, b"TLSBYTES", "no bytes after \\r\\n\\r\\n were consumed by header reader");
            server.await.unwrap();
        });
    }
}
