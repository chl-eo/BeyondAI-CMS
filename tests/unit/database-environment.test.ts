import { describe, expect, test } from "vitest";
import { getApplicationDatabaseUrl, getTestDatabaseUrl } from "@/server/database/environment";

const development = "postgresql://mindspire_dev:example@127.0.0.1:5432/mindspire_dev";
const testing = "postgresql://mindspire_test:example@127.0.0.1:5432/mindspire_test";

describe("integration database target", () => {
  test("accepts the separate local test account and database", () => {
    expect(getTestDatabaseUrl({ DATABASE_URL: development, TEST_DATABASE_URL: testing })).toBe(testing);
  });

  test.each([
    undefined,
    "",
    "invalid",
    development,
    testing.replace("mindspire_test", "postgres"),
    testing.replace("/mindspire_test", "/other_database"),
    testing.replace("127.0.0.1", "remote.example.com"),
    testing.replace("5432", "5433"),
    testing + "?schema=public",
    testing.replace(":example@", ":CHANGE_ME@"),
  ])("rejects an unverified target without exposing credentials", (url) => {
    expect(() => getTestDatabaseUrl({
      DATABASE_URL: development,
      TEST_DATABASE_URL: url,
    })).toThrow("Configure the local mindspire_test database");
  });

  test("requires a known development target before running database tests", () => {
    expect(() => getTestDatabaseUrl({ TEST_DATABASE_URL: testing })).toThrow(
      "Configure the local mindspire_dev database",
    );
  });
});

test("browser test mode requires the isolated database while normal startup requires development", () => {
  expect(getApplicationDatabaseUrl({ DATABASE_URL: development })).toBe(development);
  expect(getApplicationDatabaseUrl({ DATABASE_URL: testing, MINDSPIRE_BROWSER_TESTS: "1" })).toBe(testing);
  expect(() => getApplicationDatabaseUrl({ DATABASE_URL: development, MINDSPIRE_BROWSER_TESTS: "1" })).toThrow("mindspire_test");
  expect(() => getApplicationDatabaseUrl({ DATABASE_URL: testing })).toThrow("mindspire_dev");
});
