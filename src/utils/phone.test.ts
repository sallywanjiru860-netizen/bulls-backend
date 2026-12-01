import assert from "node:assert/strict";
import test from "node:test";
import { normalizeKenyanPhone } from "./phone.js";

test("normalizes common Kenyan phone number formats", () => {
  assert.equal(normalizeKenyanPhone("0712 345 678"), "254712345678");
  assert.equal(normalizeKenyanPhone("+254 712-345-678"), "254712345678");
});

test("rejects phone numbers outside the supported Kenyan format", () => {
  assert.throws(() => normalizeKenyanPhone("12345"), {
    message: "Enter a valid Kenyan mobile number.",
  });
});
