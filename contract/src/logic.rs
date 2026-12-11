//! PasteShield vault logic — pure Rust, no host calls, fully unit-testable
//! on any target. This is the exact logic the TEE contract runs; the
//! TypeScript local mirror (src/seal.ts) implements the same rules.
//!
//! Privacy contract: `check` returns booleans per category plus a redacted
//! copy of the text. It never returns a sealed value, and errors name the
//! FIELD, never the value.

use serde::{Deserialize, Serialize};

pub const MAX_ITEMS: usize = 20;
pub const MAX_LEN: usize = 200;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields, default)]
pub struct SealedProfile {
    pub names: Vec<String>,
    pub emails: Vec<String>,
    pub phones: Vec<String>,
    pub employee_ids: Vec<String>,
    pub secrets: Vec<String>,
    pub custom: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CategoryHits {
    pub name: bool,
    pub email: bool,
    pub phone: bool,
    pub employee_id: bool,
    pub secret: bool,
    pub custom: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckResult {
    pub sealed: bool,
    pub categories: CategoryHits,
    pub match_counts: CountHits,
    pub redacted: String,
    pub leaked: bool,
}

/// Numeric counts per category (the JSON API reports these, not booleans).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CountHits {
    pub name: usize,
    pub email: usize,
    pub phone: usize,
    pub employee_id: usize,
    pub secret: usize,
    pub custom: usize,
}

fn digits_only(s: &str) -> String {
    s.chars().filter(|c| c.is_ascii_digit()).collect()
}

fn clean_list(field: &str, values: &[String]) -> Result<Vec<String>, String> {
    if values.len() > MAX_ITEMS {
        return Err(format!("field {field} has too many items (max {MAX_ITEMS})"));
    }
    let mut out = Vec::with_capacity(values.len());
    for v in values {
        let t = v.trim();
        if t.is_empty() {
            return Err(format!("field {field} contains an empty value"));
        }
        if t.len() > MAX_LEN {
            return Err(format!(
                "field {field} value too long (max {MAX_LEN} chars)"
            ));
        }
        out.push(t.to_string());
    }
    Ok(out)
}

/// Validate + normalize a profile. Errors name the FIELD only.
pub fn validate_profile(mut p: SealedProfile) -> Result<SealedProfile, String> {
    p.names = clean_list("names", &p.names)?
        .into_iter()
        .map(|s| s.to_lowercase())
        .collect();
    p.emails = clean_list("emails", &p.emails)?
        .into_iter()
        .map(|s| s.to_lowercase())
        .collect();
    p.phones = clean_list("phones", &p.phones)?
        .into_iter()
        .map(|s| digits_only(&s))
        .collect();
    p.employee_ids = clean_list("employee_ids", &p.employee_ids)?
        .into_iter()
        .map(|s| s.to_lowercase())
        .collect();
    p.secrets = clean_list("secrets", &p.secrets)?
        .into_iter()
        .map(|s| s.to_lowercase())
        .collect();
    p.custom = clean_list("custom", &p.custom)?
        .into_iter()
        .map(|s| s.to_lowercase())
        .collect();
    let items = p.names.len()
        + p.emails.len()
        + p.phones.len()
        + p.employee_ids.len()
        + p.secrets.len()
        + p.custom.len();
    if items == 0 {
        return Err("profile is empty: seal at least one identifier".to_string());
    }
    Ok(p)
}

fn label(cat: &str) -> String {
    format!("[REDACTED:SEALED_{}]", cat.to_uppercase())
}

/// Check `text` against a sealed profile. Case-insensitive substring match
/// for text identifiers; digit-normalized match for phones (last 9 digits,
/// so country-code / leading-zero variants match).
pub fn check_text(profile: &SealedProfile, text: &str) -> CheckResult {
    let lower = text.to_lowercase();
    // spans to redact: (byte_start, byte_end, category)
    let mut spans: Vec<(usize, usize, &'static str)> = Vec::new();
    let mut counts = CategoryHits {
        name: false,
        email: false,
        phone: false,
        employee_id: false,
        secret: false,
        custom: false,
    };
    // Track numeric counts separately.
    let mut c_name = 0usize;
    let mut c_email = 0usize;
    let mut c_phone = 0usize;
    let mut c_emp = 0usize;
    let mut c_secret = 0usize;
    let mut c_custom = 0usize;

    let mut scan = |values: &[String], cat: &'static str, count: &mut usize, hit: &mut bool| {
        for value in values {
            if value.len() < 3 {
                continue;
            }
            let mut from = 0;
            while let Some(at) = lower[from..].find(value.as_str()) {
                let s = from + at;
                spans.push((s, s + value.len(), cat));
                *count += 1;
                *hit = true;
                from = s + value.len();
            }
        }
    };
    scan(&profile.names, "name", &mut c_name, &mut counts.name);
    scan(&profile.emails, "email", &mut c_email, &mut counts.email);
    scan(
        &profile.employee_ids,
        "employee_id",
        &mut c_emp,
        &mut counts.employee_id,
    );
    scan(&profile.secrets, "secret", &mut c_secret, &mut counts.secret);
    scan(&profile.custom, "custom", &mut c_custom, &mut counts.custom);

    // Phones: find digit runs in the original text, redact a run whose
    // digits contain the sealed phone's last 9 digits.
    let bytes = text.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let start = i;
            while i < bytes.len() && (bytes[i].is_ascii_digit() || bytes[i] == b' ' || bytes[i] == b'-')
            {
                i += 1;
            }
            let run = &text[start..i];
            let run_digits = digits_only(run);
            for phone in &profile.phones {
                if phone.len() < 9 {
                    continue;
                }
                let tail = &phone[phone.len() - 9..];
                if run_digits.contains(tail) {
                    spans.push((start, i, "phone"));
                    c_phone += 1;
                    counts.phone = true;
                    break;
                }
            }
        } else {
            i += 1;
        }
    }

    spans.sort_by_key(|(s, e, _)| (*s, std::cmp::Reverse(*e)));
    let mut redacted = String::with_capacity(text.len());
    let mut cursor = 0;
    for (s, e, cat) in &spans {
        if *s < cursor {
            continue; // overlapped by an earlier redaction
        }
        redacted.push_str(&text[cursor..*s]);
        redacted.push_str(&label(cat));
        cursor = *e;
    }
    redacted.push_str(&text[cursor..]);

    CheckResult {
        sealed: true,
        categories: counts,
        match_counts: CountHits {
            name: c_name,
            email: c_email,
            phone: c_phone,
            employee_id: c_emp,
            secret: c_secret,
            custom: c_custom,
        },
        redacted,
        leaked: !spans.is_empty(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn demo_profile() -> SealedProfile {
        validate_profile(SealedProfile {
            names: vec!["Ayu Lestari".to_string()],
            emails: vec!["ayu@example.id".to_string()],
            phones: vec!["081234567890".to_string()],
            employee_ids: vec!["HR-1187".to_string()],
            secrets: vec!["GajiPokok-Ayu-2026".to_string()],
            custom: vec![],
        })
        .unwrap()
    }

    #[test]
    fn check_finds_all_categories_and_redacts() {
        let p = demo_profile();
        let r = check_text(
            &p,
            "Contact Ayu Lestari at ayu@example.id or 0812-3456-7890, ref HR-1187, code GajiPokok-Ayu-2026.",
        );
        assert!(r.leaked);
        assert!(r.categories.name);
        assert!(r.categories.email);
        assert!(r.categories.phone);
        assert!(r.categories.employee_id);
        assert!(r.categories.secret);
        assert!(!r.categories.custom);
        assert!(!r.redacted.contains("Ayu Lestari"));
        assert!(!r.redacted.contains("ayu@example.id"));
        assert!(!r.redacted.contains("GajiPokok-Ayu-2026"));
        assert!(r.redacted.contains("[REDACTED:SEALED_NAME]"));
        assert!(r.redacted.contains("[REDACTED:SEALED_EMAIL]"));
    }

    #[test]
    fn check_clean_text_leaks_nothing() {
        let p = demo_profile();
        let r = check_text(&p, "Hello, please draft a polite email.");
        assert!(!r.leaked);
        assert_eq!(r.redacted, "Hello, please draft a polite email.");
    }

    #[test]
    fn validation_rejects_empty_and_oversized() {
        assert!(validate_profile(SealedProfile::default()).is_err());
        let mut p = SealedProfile::default();
        p.names = vec!["x".to_string(); 21];
        assert!(validate_profile(p).is_err());
    }

    #[test]
    fn phone_matches_across_formats() {
        let p = demo_profile();
        let r = check_text(&p, "call +62 812-3456-7890 tomorrow");
        assert!(r.categories.phone);
    }

    #[test]
    fn deny_unknown_fields() {
        let bad = r#"{"names":["Ayu"],"nickname":["x"]}"#;
        let res: Result<SealedProfile, _> = serde_json::from_str(bad);
        assert!(res.is_err());
    }
}
