import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import type { PrismaClient } from "../../generated/prisma/client";

export type AuthDatabase = Pick<PrismaClient, "user" | "account" | "session" | "verification" | "rateLimit">;
type AuthEnvironment = { secret: string; baseURL: string };

export function createStaffAuth(database: AuthDatabase, environment: AuthEnvironment) {
  return betterAuth({
    appName: "Mindspire University",
    baseURL: environment.baseURL,
    secret: environment.secret,
    database: prismaAdapter(database, { provider: "postgresql", transaction: false }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        role: { type: ["EDITOR", "REVIEWER"], required: true, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 8,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    trustedOrigins: [environment.baseURL],
    advanced: {
      // All requests reach this loopback-only app directly. Ignore spoofable proxy headers.
      ipAddress: { ipAddressHeaders: [] },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: { "/sign-in/email": { window: 60, max: 10 } },
    },
    logger: { disabled: true },
  });
}

export type StaffAuth = ReturnType<typeof createStaffAuth>;
