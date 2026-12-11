//! Integration tests for the vault logic through its public API.
//! (The WASM glue in lib.rs needs the T3N host; it is verified at
//! registration instead — see docs/SETUP-T3.md.)

use pasteshield_vault::logic::{check_text, validate_profile, SealedProfile};

fn demo() -> SealedProfile {
    validate_profile(SealedProfile {
        names: vec!["Ayu Lestari".into()],
        emails: vec!["ayu@example.id".into()],
        phones: vec!["081234567890".into()],
        employee_ids: vec!["HR-1187".into()],
        secrets: vec!["GajiPokok-Ayu-2026".into()],
        custom: vec!["RATE-AYU-VIP".into()],
    })
    .unwrap()
}

#[test]
fn sealed_check_matches_ts_mirror_cases() {
    let p = demo();
    // Same cases as the TypeScript mirror tests (test/seal.test.ts).
    let hit = check_text(
        &p,
        "Contact Ayu Lestari at ayu@example.id or 0812-3456-7890, ref HR-1187, code GajiPokok-Ayu-2026, rate RATE-AYU-VIP.",
    );
    assert!(hit.leaked);
    assert!(hit.categories.name);
    assert!(hit.categories.email);
    assert!(hit.categories.phone);
    assert!(hit.categories.employee_id);
    assert!(hit.categories.secret);
    assert!(hit.categories.custom);
    assert_eq!(hit.match_counts.name, 1);
    assert!(!hit.redacted.contains("ayu@example.id"));

    let clean = check_text(&p, "Hello, please draft a polite email.");
    assert!(!clean.leaked);
}

#[test]
fn check_result_serializes_to_json() {
    let p = demo();
    let r = check_text(&p, "Hi Ayu Lestari");
    let json = serde_json::to_string(&r).unwrap();
    assert!(json.contains("\"leaked\":true"));
    // A sealed value must never appear in the serialized answer.
    assert!(!json.contains("Ayu Lestari"));
}
