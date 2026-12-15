import password from "@inquirer/password";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { Client } from "pg";
import { parse } from "dotenv";
import { localDatabases, parseLocalDatabase } from "../src/server/database/environment";

async function isConfigured(urls: URL[]) {
  for (const [index, target] of (["development", "test"] as const).entries()) {
    const expected = localDatabases[target];
    const other = localDatabases[index === 0 ? "test" : "development"];
    const connection = new Client({
      connectionString: urls[index].toString(),
      connectionTimeoutMillis: 5_000,
    });
    try {
      await connection.connect();
      const result = await connection.query(
        `SELECT current_database() AS database, current_user AS account,
          pg_get_userbyid(d.datdba) AS owner,
          r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolreplication, r.rolbypassrls,
          has_database_privilege(current_user, $1, 'CONNECT') AS other_access,
          has_schema_privilege(current_user, 'public', 'CREATE') AS schema_access
         FROM pg_database d
         JOIN pg_roles r ON r.rolname = current_user
         WHERE d.datname = current_database()`,
        [other.name],
      );
      const row = result.rows[0];
      if (
        row.database !== expected.name || row.account !== expected.role ||
        row.owner !== expected.role || !row.schema_access ||
        row.rolsuper || row.rolcreatedb || row.rolcreaterole ||
        row.rolreplication || row.rolbypassrls || row.other_access
      ) {
        return false;
      }
    } catch {
      return false;
    } finally {
      await connection.end();
    }
  }
  return true;
}

async function main() {
  const content = existsSync(".env") ? readFileSync(".env", "utf8") : "";
  const existing = parse(content);
  const connections = [
    ["DATABASE_URL", "development"],
    ["TEST_DATABASE_URL", "test"],
  ] as const;
  const urls = connections.map(([key, target]) => {
    const settings = localDatabases[target];
    const value = existing[key];
    if (value && !value.includes(":CHANGE_ME@")) {
      return parseLocalDatabase(value, target);
    }
    const secret = randomBytes(24).toString("hex");
    return new URL(`postgresql://${settings.role}:${secret}@127.0.0.1:5432/${settings.name}`);
  });

  if (await isConfigured(urls)) {
    console.log("mindspire_dev and mindspire_test are already configured with separate restricted accounts.");
    return;
  }

  const adminPassword = await password({
    message: "PostgreSQL postgres password",
    mask: "*",
  });
  const admin = new Client({
    host: "127.0.0.1",
    port: 5432,
    user: "postgres",
    database: "postgres",
    password: adminPassword,
    connectionTimeoutMillis: 5_000,
  });

  try {
    await admin.connect();
    let updated = content;
    for (const [index, [key]] of connections.entries()) {
      const line = `${key}="${urls[index].toString()}"`;
      const pattern = new RegExp(`^(?:export\\s+)?${key}\\s*=.*$`, "gm");
      updated = pattern.test(updated)
        ? updated.replace(pattern, line)
        : updated.trimEnd() + "\n" + line + "\n";
    }
    // Persist generated credentials before creating anything so a retry uses the same accounts.
    writeFileSync(".env.setup.tmp", updated, { mode: 0o600 });
    renameSync(".env.setup.tmp", ".env");

    for (const [index, [, target]] of connections.entries()) {
      const { name, role } = localDatabases[target];
      const current = await admin.query(
        "SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = $1",
        [role],
      );
      if (current.rowCount) {
        if (Object.values(current.rows[0]).some(Boolean)) {
          throw new Error("The existing database account has elevated permissions.");
        }
      } else {
        // Names are fixed constants. Password literals are escaped separately.
        const secret = decodeURIComponent(urls[index].password).replaceAll("'", "''");
        await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${secret}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
      }

      const database = await admin.query(
        "SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname = $1",
        [name],
      );
      if (!database.rowCount) {
        await admin.query(`CREATE DATABASE "${name}" OWNER "${role}"`);
      } else if (database.rows[0].owner !== role) {
        throw new Error("The existing database belongs to a different account.");
      }
      await admin.query(`REVOKE ALL ON DATABASE "${name}" FROM PUBLIC`);
      await admin.query(`GRANT CONNECT, TEMPORARY ON DATABASE "${name}" TO "${role}"`);

      const connection = new Client({ connectionString: urls[index].toString(), connectionTimeoutMillis: 5_000 });
      try {
        await connection.connect();
        await connection.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
      } finally {
        await connection.end();
      }
      console.log(`${name} ready with its own restricted account.`);
    }
    console.log("Local credentials saved in .env. Run npm.cmd run db:migrate.");
  } finally {
    await admin.end();
  }
}

main().catch((error: unknown) => {
  const code = (error as { code?: string }).code;
  console.error(
    code === "28P01"
      ? "PostgreSQL rejected the password. Run setup again with the password from installation."
      : "Database setup failed. Check that PostgreSQL is running and the database names and accounts belong to this project.",
  );
  process.exitCode = 1;
});
