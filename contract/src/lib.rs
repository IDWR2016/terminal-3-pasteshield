//! PasteShield vault — WASM component glue.
//!
//! The pure logic lives in `logic.rs` (unit-tested natively). This module
//! only adapts it to the T3N host: tenant context, kv-store, and the
//! `contracts` export interface. It compiles only for wasm32 — `cargo test`
//! runs the logic without any host.

pub mod logic;

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::logic::{self, SealedProfile};
    use serde::Deserialize;

    wit_bindgen::generate!({
        path: "wit",
        world: "pasteshield-vault",
        generate_all,
    });

    use exports::z::pasteshield::contracts::Guest;
    use host::interfaces::{kv_store, logging};
    use host::tenant::tenant_context;

    const MAP_TAIL: &str = "pasteshield-vault";

    fn hex(bytes: &[u8]) -> String {
        bytes.iter().map(|b| format!("{b:02x}")).collect()
    }

    fn map_name() -> String {
        format!("z:{}:{MAP_TAIL}", hex(&tenant_context::tenant_did()))
    }

    fn record_key() -> Vec<u8> {
        tenant_context::calling_user_did()
    }

    fn load_profile() -> Result<Option<SealedProfile>, String> {
        match kv_store::get(&map_name(), &record_key()) {
            Some(bytes) => {
                let p: SealedProfile = serde_json::from_slice(&bytes)
                    .map_err(|_| "stored profile is corrupt".to_string())?;
                Ok(Some(p))
            }
            None => Ok(None),
        }
    }

    #[derive(Deserialize)]
    struct CheckInput {
        text: String,
        // Accepted and ignored: records are keyed by calling_user_did, never
        // by a DID taken from the input (delegation resolves the caller).
        #[serde(default)]
        pii_did: Option<String>,
    }

    struct Component;

    impl Guest for Component {
        fn store(input: Vec<u8>) -> Result<Vec<u8>, String> {
            if tenant_context::is_delegated() {
                return Err("store refused: only the owner seals their own identifiers".into());
            }
            let raw: SealedProfile = serde_json::from_slice(&input)
                .map_err(|_| "invalid profile JSON".to_string())?;
            let profile = logic::validate_profile(raw)?;
            let bytes = serde_json::to_vec(&profile)
                .map_err(|_| "serialize failed".to_string())?;
            kv_store::set(&map_name(), &record_key(), &bytes);
            logging::log("pasteshield: profile sealed");
            let items = profile.names.len()
                + profile.emails.len()
                + profile.phones.len()
                + profile.employee_ids.len()
                + profile.secrets.len()
                + profile.custom.len();
            Ok(serde_json::to_vec(&serde_json::json!({
                "ok": true, "items": items
            }))
            .unwrap())
        }

        fn check(input: Vec<u8>) -> Result<Vec<u8>, String> {
            let req: CheckInput = serde_json::from_slice(&input)
                .map_err(|_| "invalid check JSON".to_string())?;
            let _ = req.pii_did;
            match load_profile()? {
                None => Ok(serde_json::to_vec(&serde_json::json!({
                    "sealed": false, "leaked": false
                }))
                .unwrap()),
                Some(profile) => {
                    let result = logic::check_text(&profile, &req.text);
                    Ok(serde_json::to_vec(&result).unwrap())
                }
            }
        }

        fn forget(_input: Vec<u8>) -> Result<Vec<u8>, String> {
            if tenant_context::is_delegated() {
                return Err("forget refused: only the owner deletes their own identifiers".into());
            }
            kv_store::delete(&map_name(), &record_key());
            logging::log("pasteshield: profile forgotten");
            Ok(serde_json::to_vec(&serde_json::json!({ "ok": true })).unwrap())
        }
    }

    export!(Component);
}
