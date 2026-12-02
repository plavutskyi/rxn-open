//! The RXN key's sealed record in the system's key store — Windows Credential Manager, macOS Keychain — behind the
//! build flag `os-vault`, on in every desktop build (`--no-default-features` builds without it).
//!
//! What moves here is the record the page's vault seals (`apps/rxn/engine/key-vault.ts`): the key encrypted with
//! AES-GCM under the page's own non-extractable WebCrypto key and bound to its wallet, address and end date. The
//! sealing key stays in the page's storage; the record goes to the system's store. To open the key one needs both —
//! a copy of the app's web storage alone no longer has it. The key itself never comes here in the open, and the shell
//! never reads, makes or sends a key: it keeps a string the page gives it, for a desk window of rxn.gg only.
//!
//! With the flag off, or with no store on this system, the page is not told of this vault and keeps its key exactly
//! as in a browser.

use crate::policy::Role;
use std::sync::Mutex;
use tauri::{Runtime, State, Webview};

/// The service name of every entry in the system's store.
#[cfg(feature = "os-vault")]
pub const SERVICE: &str = "gg.rxn.desktop.key";
/// A sealed record is a couple of hundred bytes; anything much larger is not one.
pub const VALUE_LIMIT: usize = 2048;

/// The page's record ids for a key: `agent:` and the wallet's address in lower case (`agentId` of `key-vault.ts`).
pub fn id_ok(id: &str) -> bool {
    let Some(address) = id.strip_prefix("agent:0x") else { return false };
    address.len() == 40 && address.chars().all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c))
}

/// A record the page's adapter wrote (`apps/rxn/lib/desktop/vault.ts`): JSON with the version, the wallet the id
/// names, the key's address and end date, and the sealed bytes as base64.
pub fn value_ok(id: &str, value: &str) -> bool {
    if value.len() > VALUE_LIMIT || !id_ok(id) {
        return false;
    }
    let Ok(serde_json::Value::Object(record)) = serde_json::from_str::<serde_json::Value>(value) else { return false };
    let owner = &id["agent:".len()..];
    let b64 = |key: &str| {
        record.get(key).and_then(|v| v.as_str()).is_some_and(|s| {
            !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '='))
        })
    };
    record.get("v").and_then(|v| v.as_u64()).is_some()
        && record.get("owner").and_then(|v| v.as_str()) == Some(owner)
        && record.get("address").and_then(|v| v.as_str()).is_some_and(|a| a.len() == 42 && a.starts_with("0x"))
        && record.get("validUntil").and_then(|v| v.as_u64()).is_some()
        && b64("iv")
        && b64("data")
}

/// A store of strings by name: the system's, or a map in tests.
pub trait Secrets: Send + Sync {
    fn get(&self, account: &str) -> Result<Option<String>, String>;
    fn set(&self, account: &str, value: &str) -> Result<(), String>;
    fn delete(&self, account: &str) -> Result<(), String>;
}

/// The vault the commands use: none when the flag is off or the system has no store.
pub struct Vault {
    secrets: Option<Box<dyn Secrets>>,
    /// One writer at a time, so «keep unless something is there» is one step for every window.
    lock: Mutex<()>,
}

impl Vault {
    pub fn off() -> Vault {
        Vault { secrets: None, lock: Mutex::new(()) }
    }

    #[cfg(any(test, feature = "os-vault"))]
    pub fn with(secrets: Box<dyn Secrets>) -> Vault {
        Vault { secrets: Some(secrets), lock: Mutex::new(()) }
    }

    /// Whether the page is told of this vault.
    pub fn ready(&self) -> bool {
        self.secrets.is_some()
    }

    fn secrets(&self, id: &str) -> Result<&dyn Secrets, String> {
        if !id_ok(id) {
            return Err("not a key record".into());
        }
        self.secrets.as_deref().ok_or_else(|| "the system's key store is off".into())
    }

    /// The record kept under `id`; a value that is not a record reads as none.
    pub fn get(&self, id: &str) -> Result<Option<String>, String> {
        let secrets = self.secrets(id)?;
        let _one = self.lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        Ok(secrets.get(id)?.filter(|value| value_ok(id, value)))
    }

    pub fn put(&self, id: &str, value: &str) -> Result<(), String> {
        let secrets = self.secrets(id)?;
        if !value_ok(id, value) {
            return Err("not a key record".into());
        }
        let _one = self.lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        secrets.set(id, value)
    }

    /// Keep `value` unless a record is already there; return what is kept.
    pub fn put_if_absent(&self, id: &str, value: &str) -> Result<String, String> {
        let secrets = self.secrets(id)?;
        if !value_ok(id, value) {
            return Err("not a key record".into());
        }
        let _one = self.lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(kept) = secrets.get(id)?.filter(|kept| value_ok(id, kept)) {
            return Ok(kept);
        }
        secrets.set(id, value)?;
        Ok(value.to_string())
    }

    pub fn delete(&self, id: &str) -> Result<(), String> {
        let secrets = self.secrets(id)?;
        let _one = self.lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        secrets.delete(id)
    }
}

/// The system's store, when the build has the flag and the system has one.
pub fn system() -> Vault {
    #[cfg(feature = "os-vault")]
    {
        match system::open() {
            Ok(secrets) => return Vault::with(Box::new(secrets)),
            Err(error) => eprintln!(
                "RXN: the system's key store is not available ({error}); the key stays in the app's web storage"
            ),
        }
    }
    Vault::off()
}

#[cfg(feature = "os-vault")]
mod system {
    use super::{Secrets, SERVICE};
    use keyring_core::{Entry, Error};

    pub struct SystemSecrets;

    pub fn open() -> Result<SystemSecrets, String> {
        #[cfg(target_os = "windows")]
        let store = windows_native_keyring_store::Store::new().map_err(|e| e.to_string())?;
        #[cfg(target_os = "macos")]
        let store = apple_native_keyring_store::keychain::Store::new().map_err(|e| e.to_string())?;
        #[cfg(target_os = "linux")]
        let store = zbus_secret_service_keyring_store::Store::new().map_err(|e| e.to_string())?;
        keyring_core::set_default_store(store);
        Ok(SystemSecrets)
    }

    fn entry(account: &str) -> Result<Entry, String> {
        Entry::new(SERVICE, account).map_err(|e| e.to_string())
    }

    impl Secrets for SystemSecrets {
        fn get(&self, account: &str) -> Result<Option<String>, String> {
            match entry(account)?.get_password() {
                Ok(value) => Ok(Some(value)),
                Err(Error::NoEntry) => Ok(None),
                Err(error) => Err(error.to_string()),
            }
        }

        fn set(&self, account: &str, value: &str) -> Result<(), String> {
            entry(account)?.set_password(value).map_err(|e| e.to_string())
        }

        fn delete(&self, account: &str) -> Result<(), String> {
            match entry(account)?.delete_credential() {
                Ok(()) | Err(Error::NoEntry) => Ok(()),
                Err(error) => Err(error.to_string()),
            }
        }
    }
}

/// Only a desk window of the app reaches the vault; a block's window never keeps the key.
fn signer<R: Runtime>(webview: &Webview<R>) -> Result<(), String> {
    match Role::of(webview.window().label()) {
        Some(role) if role.signs() => Ok(()),
        _ => Err("this window does not keep the key".into()),
    }
}

#[tauri::command]
pub fn rxn_vault_get<R: Runtime>(
    webview: Webview<R>,
    vault: State<'_, Vault>,
    id: String,
) -> Result<Option<String>, String> {
    signer(&webview)?;
    vault.get(&id)
}

#[tauri::command]
pub fn rxn_vault_put<R: Runtime>(
    webview: Webview<R>,
    vault: State<'_, Vault>,
    id: String,
    value: String,
) -> Result<(), String> {
    signer(&webview)?;
    vault.put(&id, &value)
}

#[tauri::command]
pub fn rxn_vault_put_if_absent<R: Runtime>(
    webview: Webview<R>,
    vault: State<'_, Vault>,
    id: String,
    value: String,
) -> Result<String, String> {
    signer(&webview)?;
    vault.put_if_absent(&id, &value)
}

#[tauri::command]
pub fn rxn_vault_delete<R: Runtime>(webview: Webview<R>, vault: State<'_, Vault>, id: String) -> Result<(), String> {
    signer(&webview)?;
    vault.delete(&id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::Arc;

    #[derive(Default, Clone)]
    struct Map(Arc<Mutex<HashMap<String, String>>>);

    impl Secrets for Map {
        fn get(&self, account: &str) -> Result<Option<String>, String> {
            Ok(self.0.lock().unwrap().get(account).cloned())
        }
        fn set(&self, account: &str, value: &str) -> Result<(), String> {
            self.0.lock().unwrap().insert(account.into(), value.into());
            Ok(())
        }
        fn delete(&self, account: &str) -> Result<(), String> {
            self.0.lock().unwrap().remove(account);
            Ok(())
        }
    }

    const OWNER: &str = "0x00000000000000000000000000000000000000aa";
    fn id() -> String {
        format!("agent:{OWNER}")
    }
    fn record(address_tail: &str) -> String {
        serde_json::json!({ "v": 1, "owner": OWNER, "address": format!("0x{:0>40}", address_tail), "validUntil": 1_900_000_000_000u64, "iv": "AAECAwQFBgcICQoL", "data": "c2VhbGVkIGJ5dGVz" }).to_string()
    }

    #[test]
    fn ids_are_the_pages_record_ids() {
        assert!(id_ok(&id()));
        assert!(!id_ok("seal"), "the sealing key never leaves the page");
        assert!(!id_ok("agent:0xAA00000000000000000000000000000000000000"), "lower case, as the page writes it");
        assert!(!id_ok("agent:0x00"));
        assert!(!id_ok("agent:0x00000000000000000000000000000000000000aa/../x"));
    }

    #[test]
    fn values_are_sealed_records_of_their_wallet() {
        assert!(value_ok(&id(), &record("bb")));
        let other = record("bb").replace(OWNER, "0x00000000000000000000000000000000000000cc");
        assert!(!value_ok(&id(), &other), "a record of another wallet");
        assert!(!value_ok(&id(), r#"{"key":"0x1234"}"#), "a key in the open is not a record");
        assert!(!value_ok(&id(), &"x".repeat(VALUE_LIMIT + 1)));
        assert!(!value_ok(&id(), "not json"));
    }

    #[test]
    fn off_without_a_store() {
        let vault = Vault::off();
        assert!(!vault.ready());
        assert!(vault.get(&id()).is_err());
        assert!(vault.put(&id(), &record("bb")).is_err());
    }

    #[test]
    fn keeps_reads_and_forgets() {
        let map = Map::default();
        let vault = Vault::with(Box::new(map.clone()));
        assert!(vault.ready());
        assert_eq!(vault.get(&id()).unwrap(), None);
        vault.put(&id(), &record("bb")).unwrap();
        assert_eq!(vault.get(&id()).unwrap(), Some(record("bb")));
        vault.delete(&id()).unwrap();
        assert_eq!(vault.get(&id()).unwrap(), None);
        assert!(vault.put("seal", &record("bb")).is_err());
        assert!(vault.put(&id(), "{}").is_err());
    }

    #[test]
    fn put_if_absent_keeps_the_first() {
        let vault = Vault::with(Box::new(Map::default()));
        assert_eq!(vault.put_if_absent(&id(), &record("bb")).unwrap(), record("bb"));
        assert_eq!(vault.put_if_absent(&id(), &record("cc")).unwrap(), record("bb"));
    }

    #[test]
    fn a_broken_entry_reads_as_none_and_is_replaced() {
        let map = Map::default();
        map.set(&id(), "garbage").unwrap();
        let vault = Vault::with(Box::new(map));
        assert_eq!(vault.get(&id()).unwrap(), None);
        assert_eq!(vault.put_if_absent(&id(), &record("cc")).unwrap(), record("cc"));
    }

    /// The system's own store — Windows Credential Manager, macOS Keychain — kept, read, kept-first and forgotten, under
    /// a wallet no one has. It writes to the person's store, so it runs only when asked: `npm run test:vault`.
    #[cfg(feature = "os-vault")]
    #[test]
    #[ignore = "writes to the system's key store; npm run test:vault"]
    fn system_store_keeps_reads_and_forgets() {
        let vault = system();
        assert!(vault.ready(), "the system's key store did not open");
        let id = "agent:0x0000000000000000000000000000000000000ee1";
        let record = |tail: &str| record("bb").replace(OWNER, &id["agent:".len()..]).replace("bb", tail);
        vault.delete(id).unwrap();
        assert_eq!(vault.get(id).unwrap(), None);
        vault.put(id, &record("bb")).unwrap();
        assert_eq!(vault.get(id).unwrap(), Some(record("bb")));
        assert_eq!(vault.put_if_absent(id, &record("cc")).unwrap(), record("bb"));
        vault.delete(id).unwrap();
        assert_eq!(vault.get(id).unwrap(), None);
        assert_eq!(vault.put_if_absent(id, &record("cc")).unwrap(), record("cc"));
        vault.delete(id).unwrap();
        assert_eq!(vault.get(id).unwrap(), None);
    }
}
