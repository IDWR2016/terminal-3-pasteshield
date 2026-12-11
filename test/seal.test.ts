import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  checkSealed,
  forgetSealed,
  hasSealed,
  storeSealed,
  validateProfile,
} from "../src/seal.ts";

const DID = "test-did-seal-1";

beforeEach(() => {
  forgetSealed(DID);
});

describe("sealed vault (local mirror)", () => {
  it("stores and reports sealed status", () => {
    assert.equal(hasSealed(DID), false);
    const r = storeSealed(DID, {
      names: ["Ayu Lestari"],
      emails: ["ayu@example.id"],
    });
    assert.equal(r.items, 2);
    assert.equal(hasSealed(DID), true);
  });

  it("check returns yes/no per category and a redacted copy — never the value", () => {
    storeSealed(DID, {
      names: ["Ayu Lestari"],
      emails: ["ayu@example.id"],
      phones: ["081234567890"],
      employee_ids: ["HR-1187"],
      secrets: ["GajiPokok-Ayu-2026"],
    });
    const r = checkSealed(
      DID,
      "Contact Ayu Lestari at ayu@example.id or 0812-3456-7890, ref HR-1187, code GajiPokok-Ayu-2026.",
    );
    assert.equal(r.sealed, true);
    assert.equal(r.leaked, true);
    assert.deepEqual(r.categories, {
      name: true,
      email: true,
      phone: true,
      employee_id: true,
      secret: true,
      custom: false,
    });
    assert.doesNotMatch(r.redacted, /Ayu Lestari|ayu@example\.id|GajiPokok-Ayu-2026/);
    assert.match(r.redacted, /\[REDACTED:SEALED_NAME\]/);
    assert.match(r.redacted, /\[REDACTED:SEALED_EMAIL\]/);
  });

  it("clean text leaks nothing", () => {
    storeSealed(DID, { names: ["Ayu Lestari"] });
    const r = checkSealed(DID, "Hello, please draft a polite email.");
    assert.equal(r.leaked, false);
    assert.equal(r.redacted, "Hello, please draft a polite email.");
  });

  it("unknown DID means not sealed", () => {
    const r = checkSealed("nobody-here", "Ayu Lestari");
    assert.equal(r.sealed, false);
    assert.equal(r.leaked, false);
  });

  it("forget deletes the profile", () => {
    storeSealed(DID, { names: ["Ayu Lestari"] });
    assert.equal(forgetSealed(DID), true);
    assert.equal(hasSealed(DID), false);
    assert.equal(forgetSealed(DID), false);
  });

  it("validation rejects unknown fields and empty profiles, naming the field only", () => {
    assert.throws(() => validateProfile({ nickname: ["Ayu"] }), /unknown field: nickname/);
    assert.throws(() => storeSealed(DID, {}), /empty/);
    assert.throws(() => storeSealed(DID, { names: "Ayu" }), /field names must be an array/);
    assert.throws(
      () => storeSealed(DID, { names: Array(21).fill("x") }),
      /field names has too many items/,
    );
  });
});
