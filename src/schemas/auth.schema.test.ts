import assert from "node:assert/strict";
import test from "node:test";
import { changeCredentialsSchema, registrationSchema } from "./auth.schema.js";

test("admin registration and password changes accept six-character passwords only", () => {
  const registration = {
    email: "owner@example.com",
    registrationCode: "a".repeat(32),
  };
  assert.equal(registrationSchema.safeParse({ ...registration, password: "123456" }).success, true);
  assert.equal(registrationSchema.safeParse({ ...registration, password: "12345" }).success, false);

  const credentials = { currentPassword: "old-password" };
  assert.equal(
    changeCredentialsSchema.safeParse({ ...credentials, newPassword: "123456" }).success,
    true,
  );
  assert.equal(
    changeCredentialsSchema.safeParse({ ...credentials, newPassword: "12345" }).success,
    false,
  );
});
