import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function create() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) });
}

/** Connects on first use, so a build does not need the database. */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_, key) {
    const client = (globalForPrisma.prisma ??= create());
    const value = Reflect.get(client, key);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export type Tx = Prisma.TransactionClient;

/** Every stock, approval and journal change runs in here: all of it is saved, or none of it. */
export function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { maxWait: 15_000, timeout: 45_000 });
}

/** The delegate of a model picked at run time, for the generic document and master-data engines. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const model = (db: Tx | PrismaClient, name: string): any => (db as any)[name];
