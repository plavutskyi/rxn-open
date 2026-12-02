//! The person's own wallet, in their browser.
//!
//! A wallet is a browser's extension (Rabby, MetaMask …), and the app's windows have none. So the bridge hands the page
//! one more wallet the way wallets are found (EIP-6963), «Wallet in your browser», and whatever the page asks it —
//! connect, sign — is asked on rxn.gg in the person's browser, where their wallet is: the shell opens
//! `rxn.gg/desktop#<the ask>` there, the person sees what is asked and answers in their wallet, and the page there
//! gives the answer back to the app as `rxn://wallet?id=…&r=…` — the system hands that address to the running app
//! (the deep-link plugin; a second start of the app forwards it). The page in the app polls for its answer.
//!
//! The ask rides in the address's fragment, which no server ever sees; the answer comes back through the system only.
//! A signature therefore reaches no one but this app — a link someone else made can have a person sign, but never
//! gives them the signature. What may be asked is a short list (`METHODS`); a transaction is not on it: deposits go
//! from rxn.gg in the browser. The shell never signs, never holds a key and never sends anything anywhere: it carries
//! the ask out and the answer in, and checks the answer's shape on the way.

use crate::policy::Role;
use crate::windows::Shell;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, Runtime, State, Webview};
use tauri_plugin_opener::OpenerExt;
use url::Url;

/// The scheme the system hands to the app, and the host of a wallet's answer: `rxn://wallet?…`.
pub const SCHEME: &str = "rxn";
pub const ANSWER_HOST: &str = "wallet";
/// The page on rxn.gg that asks the person's wallet.
pub const ASK_PATH: &str = "/desktop";
/// What the page in the app may ask the wallet in the browser.
pub const METHODS: &[&str] = &["eth_requestAccounts", "eth_signTypedData_v4", "personal_sign"];
/// An ask is a few hundred bytes of typed data or a message; anything much larger is not one.
pub const ASK_LIMIT: usize = 12_000;
pub const ANSWER_LIMIT: usize = 2_000;
/// An ask nobody answered is let go after this: the page in the app hears «your wallet did not answer».
pub const ASK_LIFE: Duration = Duration::from_secs(10 * 60);

/// What the page in the app asks: a method of `METHODS` with its parameters, for the account and network it knows.
#[derive(Deserialize, Debug)]
pub struct Ask {
    pub method: String,
    #[serde(default)]
    pub params: Value,
    #[serde(default)]
    pub account: Option<String>,
    #[serde(default)]
    pub chain: Option<String>,
}

struct Waiting {
    id: String,
    window: String,
    method: String,
    since: Instant,
    answer: Option<Value>,
}

/// The one ask out at a time: a person has one browser, and a newer ask replaces an older one.
#[derive(Default)]
pub struct Asks(Mutex<Option<Waiting>>);

fn hex(text: &str, len: Option<usize>) -> bool {
    let Some(digits) = text.strip_prefix("0x") else { return false };
    !digits.is_empty() && len.is_none_or(|n| digits.len() == n) && digits.chars().all(|c| c.is_ascii_hexdigit())
}

pub fn address_ok(text: &str) -> bool {
    hex(text, Some(40))
}

/// A network as wallets name it: `0x` and up to 16 hex digits, not zero.
pub fn chain_ok(text: &str) -> bool {
    hex(text, None) && text.len() <= 18 && u64::from_str_radix(&text[2..], 16).is_ok_and(|n| n > 0)
}

fn id_ok(id: &str) -> bool {
    id.len() == 32 && id.chars().all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c))
}

/// The ask as the page on rxn.gg reads it, or why it is not one.
pub fn ask_payload(id: &str, ask: &Ask) -> Result<String, String> {
    if !METHODS.contains(&ask.method.as_str()) {
        return Err("not asked of a wallet in the browser".into());
    }
    if ask.account.as_deref().is_some_and(|a| !address_ok(a)) || ask.chain.as_deref().is_some_and(|c| !chain_ok(c)) {
        return Err("not an account or a network".into());
    }
    let params = match (ask.method.as_str(), &ask.params) {
        ("eth_requestAccounts", _) => json!([]),
        ("eth_signTypedData_v4", Value::Array(p))
            if p.len() == 2 && p[0].as_str().is_some_and(address_ok) && p[1].is_string() =>
        {
            ask.params.clone()
        }
        ("personal_sign", Value::Array(p))
            if p.len() == 2
                && p[0].as_str().is_some_and(|m| m.len() % 2 == 0 && (hex(m, None) || m == "0x"))
                && p[1].as_str().is_some_and(address_ok) =>
        {
            ask.params.clone()
        }
        _ => return Err("not what this method takes".into()),
    };
    if ask.method != "eth_requestAccounts" && ask.account.is_none() {
        return Err("a signature for no account".into());
    }
    // Connecting asks for whichever account the person picks in the browser, never the one the app knew.
    let account = if ask.method == "eth_requestAccounts" { None } else { ask.account.as_deref() };
    let payload =
        json!({ "v": 1, "id": id, "method": ask.method, "params": params, "account": account, "chain": ask.chain })
            .to_string();
    if payload.len() > ASK_LIMIT {
        return Err("too long to be an ask".into());
    }
    Ok(payload)
}

/// The address the browser opens: rxn.gg's page with the ask in its fragment.
pub fn ask_url(origin: &str, payload: &str) -> Option<Url> {
    let mut url = Url::parse(origin).ok()?.join(ASK_PATH).ok()?;
    let fragment: String = url::form_urlencoded::byte_serialize(payload.as_bytes()).collect();
    url.set_fragment(Some(&fragment));
    Some(url)
}

/// A wallet's answer from `rxn://wallet?id=…&r=…`: the id it answers and what it says, checked for its method.
pub fn answer_of(url: &Url) -> Option<(String, Value)> {
    if url.scheme() != SCHEME || url.host_str() != Some(ANSWER_HOST) || url.as_str().len() > ANSWER_LIMIT * 4 {
        return None;
    }
    let (mut id, mut raw) = (None, None);
    for (name, value) in url.query_pairs() {
        match name.as_ref() {
            "id" if id.is_none() => id = Some(value.into_owned()),
            "r" if raw.is_none() => raw = Some(value.into_owned()),
            _ => return None,
        }
    }
    let (id, raw) = (id?, raw?);
    if !id_ok(&id) || raw.len() > ANSWER_LIMIT {
        return None;
    }
    let answer: Value = serde_json::from_str(&raw).ok()?;
    Some((id, answer))
}

/// Whether an answer is what `method` gives: an account and its network, a signature, or a refusal with its code.
pub fn answer_ok(method: &str, answer: &Value) -> bool {
    let Value::Object(fields) = answer else { return false };
    if let Some(error) = fields.get("error") {
        return fields.len() == 1
            && error.get("code").and_then(Value::as_i64).is_some()
            && error.get("message").and_then(Value::as_str).is_some_and(|m| m.chars().count() <= 200);
    }
    let Some(result) = fields.get("result") else { return false };
    match method {
        "eth_requestAccounts" => {
            fields.len() == 2
                && result.as_array().is_some_and(|a| a.len() == 1 && a[0].as_str().is_some_and(address_ok))
                && fields.get("chain").and_then(Value::as_str).is_some_and(chain_ok)
        }
        // r, s and v: 65 bytes, as an account's own key signs.
        _ => fields.len() == 1 && result.as_str().is_some_and(|s| hex(s, Some(130))),
    }
}

impl Asks {
    /// A new ask out; an older one waiting is let go (its page hears so at its next poll).
    fn start(&self, id: String, window: String, method: String) {
        let mut slot = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        *slot = Some(Waiting { id, window, method, since: Instant::now(), answer: None });
    }

    /// Keep an answer for the ask waiting with this id; the window that asked, to bring it to the front.
    pub fn answer(&self, id: &str, answer: Value) -> Option<String> {
        let mut slot = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let waiting = slot.as_mut().filter(|w| w.id == id && w.answer.is_none())?;
        // An answer of the wrong shape ends the ask at once: the page hears the wallet failed, rather than waiting on.
        waiting.answer = Some(if answer_ok(&waiting.method, &answer) {
            answer
        } else {
            json!({ "error": { "code": -32603, "message": "The answer from the browser was not one." } })
        });
        Some(waiting.window.clone())
    }

    /// What the window's ask has: its answer (once), nothing yet, or why it will have none.
    pub fn poll(&self, id: &str, window: &str, now: Instant) -> Result<Option<Value>, String> {
        let mut slot = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let Some(waiting) = slot.as_mut().filter(|w| w.id == id && w.window == window) else {
            return Err("replaced".into());
        };
        if let Some(answer) = waiting.answer.take() {
            *slot = None;
            return Ok(Some(answer));
        }
        if now.duration_since(waiting.since) > ASK_LIFE {
            *slot = None;
            return Err("expired".into());
        }
        Ok(None)
    }

    /// The window's ask let go: the page stopped waiting.
    pub fn cancel(&self, id: &str, window: &str) {
        let mut slot = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if slot.as_ref().is_some_and(|w| w.id == id && w.window == window) {
            *slot = None;
        }
    }
}

fn new_id() -> Result<String, String> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// Only a desk window asks a wallet: a block's window never signs.
fn desk(webview: &Webview<impl Runtime>) -> Result<String, String> {
    let label = webview.window().label().to_string();
    match Role::of(&label) {
        Some(role) if role.signs() => Ok(label),
        _ => Err("this window does not ask a wallet".into()),
    }
}

/// The system handed the app `rxn://…`: a wallet's answer goes to its ask, and the window that asked comes forward.
pub fn on_open<R: Runtime>(app: &AppHandle<R>, urls: &[Url]) {
    for url in urls {
        let Some((id, answer)) = answer_of(url) else { continue };
        let Some(label) = app.state::<Asks>().answer(&id, answer) else { continue };
        if let Some(window) = app.get_webview_window(&label) {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}

#[tauri::command]
pub fn rxn_wallet_ask<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
    asks: State<'_, Asks>,
    ask: Ask,
) -> Result<String, String> {
    let window = desk(&webview)?;
    let id = new_id()?;
    let payload = ask_payload(&id, &ask)?;
    let url = ask_url(&app.state::<Shell>().site.origin, &payload).ok_or("no address for the ask")?;
    asks.start(id.clone(), window, ask.method);
    // A development build on a local RXN says where the ask went, for the one checking the way back by hand.
    #[cfg(debug_assertions)]
    eprintln!("RXN (debug): the wallet's ask is at {url}");
    app.opener().open_url(url.as_str(), None::<&str>).map_err(|e| {
        asks.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).take();
        format!("the browser did not open ({e})")
    })?;
    Ok(id)
}

#[tauri::command]
pub fn rxn_wallet_answer<R: Runtime>(
    webview: Webview<R>,
    asks: State<'_, Asks>,
    id: String,
) -> Result<Option<Value>, String> {
    let window = desk(&webview)?;
    asks.poll(&id, &window, Instant::now())
}

#[tauri::command]
pub fn rxn_wallet_cancel<R: Runtime>(webview: Webview<R>, asks: State<'_, Asks>, id: String) -> Result<(), String> {
    let window = desk(&webview)?;
    asks.cancel(&id, &window);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: &str = "0x00000000000000000000000000000000000000aa";
    const ID: &str = "0123456789abcdef0123456789abcdef";

    fn ask(method: &str, params: Value) -> Ask {
        Ask { method: method.into(), params, account: Some(ME.into()), chain: Some("0xa4b1".into()) }
    }

    fn sig() -> String {
        format!("0x{}", "ab".repeat(65))
    }

    #[test]
    fn asks_are_the_short_list_with_their_own_parameters() {
        assert!(ask_payload(ID, &ask("eth_requestAccounts", Value::Null)).is_ok());
        assert!(ask_payload(ID, &ask("eth_signTypedData_v4", json!([ME, "{\"domain\":{}}"]))).is_ok());
        assert!(ask_payload(ID, &ask("personal_sign", json!(["0x68656c6c6f", ME]))).is_ok());
        assert!(ask_payload(ID, &ask("eth_sendTransaction", json!([{ "to": ME }]))).is_err(), "no transaction");
        assert!(ask_payload(ID, &ask("eth_sign", json!([ME, "0x00"]))).is_err());
        assert!(ask_payload(ID, &ask("eth_signTypedData_v4", json!(["0x12", "{}"]))).is_err());
        assert!(ask_payload(ID, &ask("eth_signTypedData_v4", json!([ME, "x".repeat(ASK_LIMIT)]))).is_err());
        assert!(ask_payload(ID, &ask("personal_sign", json!(["hello", ME]))).is_err(), "a message goes as hex");
        assert!(ask_payload(ID, &ask("personal_sign", json!(["0x686", ME]))).is_err(), "in whole bytes");
        let connect: Value =
            serde_json::from_str(&ask_payload(ID, &ask("eth_requestAccounts", Value::Null)).unwrap()).unwrap();
        assert_eq!(connect["account"], Value::Null, "connecting asks for any account");
        let mut nobody = ask("personal_sign", json!(["0x00", ME]));
        nobody.account = None;
        assert!(ask_payload(ID, &nobody).is_err());
        let mut odd = ask("eth_requestAccounts", Value::Null);
        odd.chain = Some("0x0".into());
        assert!(ask_payload(ID, &odd).is_err());
    }

    #[test]
    fn the_ask_rides_in_the_fragment_of_rxn_gg_desktop() {
        let payload = ask_payload(ID, &ask("eth_requestAccounts", Value::Null)).unwrap();
        let url = ask_url("https://rxn.gg", &payload).unwrap();
        assert_eq!(url.origin().ascii_serialization(), "https://rxn.gg");
        assert_eq!(url.path(), "/desktop");
        assert_eq!(url.query(), None, "nothing a server would see");
        let back: String = url::form_urlencoded::parse(format!("x={}", url.fragment().unwrap()).as_bytes())
            .next()
            .map(|(_, v)| v.into_owned())
            .unwrap();
        let back: Value = serde_json::from_str(&back).unwrap();
        assert_eq!(back["id"], ID);
        assert_eq!(back["method"], "eth_requestAccounts");
        assert_eq!(back["account"], Value::Null, "connecting asks for any account");
        assert_eq!(back["chain"], "0xa4b1");
    }

    #[test]
    fn answers_come_by_rxn_wallet_only_and_in_their_shape() {
        let url = |q: &str| Url::parse(&format!("rxn://wallet?{q}")).unwrap();
        let r = |v: Value| url::form_urlencoded::byte_serialize(v.to_string().as_bytes()).collect::<String>();
        let (id, answer) = answer_of(&url(&format!("id={ID}&r={}", r(json!({ "result": sig() }))))).unwrap();
        assert_eq!(id, ID);
        assert!(answer_ok("personal_sign", &answer));
        assert!(!answer_ok("eth_requestAccounts", &answer));
        assert!(answer_of(&Url::parse(&format!("rxn://other?id={ID}&r=%7B%7D")).unwrap()).is_none());
        assert!(answer_of(&Url::parse(&format!("https://wallet/?id={ID}&r=%7B%7D")).unwrap()).is_none());
        assert!(answer_of(&url(&format!("id=xyz&r={}", r(json!({}))))).is_none());
        assert!(answer_of(&url(&format!("id={ID}&r=%7B%7D&more=1"))).is_none());
        let accounts = json!({ "result": [ME], "chain": "0xa4b1" });
        assert!(answer_ok("eth_requestAccounts", &accounts));
        assert!(!answer_ok("eth_requestAccounts", &json!({ "result": [ME, ME], "chain": "0xa4b1" })));
        assert!(!answer_ok("eth_requestAccounts", &json!({ "result": [ME] })));
        assert!(answer_ok("eth_signTypedData_v4", &json!({ "error": { "code": 4001, "message": "declined" } })));
        assert!(!answer_ok("eth_signTypedData_v4", &json!({ "result": "0x1234" })));
        assert!(!answer_ok("eth_signTypedData_v4", &json!({ "result": sig(), "extra": 1 })));
    }

    #[test]
    fn one_ask_at_a_time_answered_once_to_its_own_window() {
        let asks = Asks::default();
        let now = Instant::now();
        asks.start(ID.into(), "main".into(), "personal_sign".into());
        assert_eq!(asks.poll(ID, "main", now), Ok(None));
        assert!(asks.poll(ID, "desk-2", now).is_err(), "another window's");
        assert_eq!(asks.answer("ffffffffffffffffffffffffffffffff", json!({ "result": sig() })), None, "another ask");
        assert_eq!(asks.answer(ID, json!({ "result": sig() })), Some("main".into()));
        assert_eq!(asks.answer(ID, json!({ "result": sig() })), None, "answered once");
        assert_eq!(asks.poll(ID, "main", now), Ok(Some(json!({ "result": sig() }))));
        assert!(asks.poll(ID, "main", now).is_err(), "taken");
    }

    #[test]
    fn an_answer_of_the_wrong_shape_ends_the_ask_with_an_error() {
        let asks = Asks::default();
        asks.start(ID.into(), "main".into(), "personal_sign".into());
        assert_eq!(asks.answer(ID, json!({ "result": "0x12" })), Some("main".into()));
        let got = asks.poll(ID, "main", Instant::now()).unwrap().unwrap();
        assert_eq!(got["error"]["code"], -32603);
    }

    #[test]
    fn a_newer_ask_replaces_an_older_and_none_waits_forever() {
        let asks = Asks::default();
        let now = Instant::now();
        asks.start(ID.into(), "main".into(), "personal_sign".into());
        asks.start("ffffffffffffffffffffffffffffffff".into(), "main".into(), "personal_sign".into());
        assert_eq!(asks.poll(ID, "main", now), Err("replaced".into()));
        assert_eq!(
            asks.poll("ffffffffffffffffffffffffffffffff", "main", now + ASK_LIFE + Duration::from_secs(1)),
            Err("expired".into())
        );
        asks.start(ID.into(), "main".into(), "personal_sign".into());
        asks.cancel(ID, "main");
        assert!(asks.poll(ID, "main", now).is_err());
    }

    #[test]
    fn networks_and_accounts() {
        assert!(chain_ok("0xa4b1") && chain_ok("0x66eee") && chain_ok("0x1"));
        assert!(!chain_ok("0x0") && !chain_ok("42161") && !chain_ok("0x") && !chain_ok("0xfffffffffffffffff"));
        assert!(address_ok(ME) && !address_ok("0x12") && !address_ok("00000000000000000000000000000000000000aa00"));
    }
}
