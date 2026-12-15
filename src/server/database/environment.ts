export type DatabaseEnvironment = {
  [key: string]: string | undefined;
  DATABASE_URL?: string;
  TEST_DATABASE_URL?: string;
  MINDSPIRE_BROWSER_TESTS?: string;
};

export const localDatabases = {
  development: { name: "mindspire_dev", role: "mindspire_dev" },
  test: { name: "mindspire_test", role: "mindspire_test" },
} as const;

export function parseLocalDatabase(
  value: string | undefined,
  target: keyof typeof localDatabases,
): URL {
  const expected = localDatabases[target];
  const fail = () => new Error(`Configure the local ${expected.name} database with its own ${expected.role} account.`);
  if (!value) throw fail();

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw fail();
  }

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    (url.port || "5432") !== "5432" ||
    url.pathname !== "/" + expected.name ||
    decodeURIComponent(url.username) !== expected.role ||
    !url.password ||
    decodeURIComponent(url.password) === "CHANGE_ME" ||
    url.search ||
    url.hash
  ) {
    throw fail();
  }
  return url;
}

export function getTestDatabaseUrl(environment: DatabaseEnvironment): string {
  parseLocalDatabase(environment.DATABASE_URL, "development");
  return parseLocalDatabase(environment.TEST_DATABASE_URL, "test").toString();
}

export function getApplicationDatabaseUrl(environment: DatabaseEnvironment): string {
  const target = environment.MINDSPIRE_BROWSER_TESTS === "1" ? "test" : "development";
  return parseLocalDatabase(environment.DATABASE_URL, target).toString();
}
