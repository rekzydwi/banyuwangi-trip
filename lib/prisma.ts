// Prisma Client singleton with schema versioning to prevent stale singleton cache
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  schemaVersion: string | undefined;
};

const SCHEMA_VERSION = "v-trip-banyuwangi-2026";

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    console.warn(
      "DATABASE_URL is not set. Prisma client will not be able to connect to the database."
    );
    return new Proxy({} as PrismaClient, {
      get(_target, prop) {
        if (prop === "then") return undefined;
        if (typeof prop === "symbol") return undefined;
        if (prop === "$connect" || prop === "$disconnect") {
          return () => Promise.resolve();
        }
        if ((_target as any)[prop] !== undefined) {
          return (_target as any)[prop];
        }
        throw new Error(
          `Prisma client is not initialized because DATABASE_URL is not set. Attempted to access: ${String(prop)}`
        );
      },
      set(_target, prop, value) {
        (_target as any)[prop] = value;
        return true;
      },
    });
  }

  const adapter = new PrismaPg({ connectionString, max: 25 });
  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"],
  });
}

function getPrismaInstance(): PrismaClient {
  if (
    globalForPrisma.prisma &&
    globalForPrisma.schemaVersion === SCHEMA_VERSION
  ) {
    return globalForPrisma.prisma;
  }

  const client = createPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
    globalForPrisma.schemaVersion = SCHEMA_VERSION;
  }
  return client;
}

export const prisma = getPrismaInstance();
