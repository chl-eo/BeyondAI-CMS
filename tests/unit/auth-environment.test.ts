import { expect, test } from "vitest";
import { isStaffRole } from "@/features/auth/roles";
import { readAuthEnvironment } from "@/server/auth/environment";

const secret = "test-authentication-secret-with-at-least-32-characters";

test("requires a private authentication secret", () => {
  expect(() => readAuthEnvironment({ ...process.env, BETTER_AUTH_SECRET: "" })).toThrow("staff:setup");
});

test("accepts the loopback URL and rejects external authentication origins", () => {
  expect(readAuthEnvironment({
    ...process.env, BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: "http://127.0.0.1:3000",
  }).baseURL).toBe("http://127.0.0.1:3000");
  expect(() => readAuthEnvironment({
    ...process.env, BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: "https://external.example",
  })).toThrow("loopback");
});

test("only the two staff roles are recognized", () => {
  expect(isStaffRole("EDITOR")).toBe(true);
  expect(isStaffRole("REVIEWER")).toBe(true);
  for (const value of ["admin", "", undefined, null]) {
    expect(isStaffRole(value)).toBe(false);
  }
});
