import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { PrismaClient } from "../../generated/prisma/client";
import { isStaffRole, type StaffRole } from "../../features/auth/roles";

export type StaffCredential = {
  role: StaffRole;
  name: string;
  email: string;
  password: string;
};

export async function provisionStaff(database: PrismaClient, credentials: StaffCredential[]) {
  if (
    credentials.length !== 2 ||
    new Set(credentials.map(account => account.role)).size !== 2 ||
    new Set(credentials.map(account => account.email)).size !== 2 ||
    credentials.some(account => !isStaffRole(account.role) ||
      typeof account.password !== "string" || account.password.length < 12 || account.password.length > 128 ||
      typeof account.email !== "string" || !/^\S+@\S+\.\S+$/.test(account.email))
  ) {
    throw new Error("Provide two distinct staff accounts with passwords of 12–128 characters.");
  }
  const hashes = await Promise.all(credentials.map(account => hashPassword(account.password)));

  return database.$transaction(async transaction => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(730006)::text`;
    let created = 0;
    for (const [index, account] of credentials.entries()) {
      const existing = await transaction.user.findUnique({
        where: { role: account.role },
        include: { accounts: { where: { providerId: "credential" } } },
      });
      if (existing) {
        const storedHash = existing.accounts[0]?.password;
        if (existing.email !== account.email || !storedHash ||
            !await verifyPassword({ hash: storedHash, password: account.password })) {
          throw new Error("The existing staff account differs from the local credentials file.");
        }
        continue;
      }
      const id = randomUUID();
      await transaction.user.create({
        data: {
          id,
          name: account.name,
          email: account.email,
          role: account.role,
          emailVerified: true,
          accounts: {
            create: {
              id: randomUUID(), accountId: id, providerId: "credential", password: hashes[index],
            },
          },
        },
      });
      created++;
    }
    return created;
  });
}
