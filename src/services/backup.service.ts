import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { AppError } from "@/lib/errors";
import { prisma, transaction, type Tx } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { deleteFile, fileExists, readStored, saveFile, storageName } from "@/lib/storage";
import { reconcile } from "./accounting.service";
import { audit, type Actor } from "./audit.service";
import { notifyAdmins } from "./notification.service";

// A backup is one text line per block of rows: table, number of rows, the rows as JSON.
// It is compressed and then encrypted with a key made from AUTH_SECRET, so the file is of
// no use to anyone who finds it, and can only be restored where that secret is known.
const MAGIC = Buffer.from("CWMSBK1\n");
const BLOCK = 500;
/** Sign-ins are not carried over: after a restore everyone signs in again. */
const SKIP = ["_prisma_migrations", "user_sessions", "backups"];

const key = (salt: Buffer) => {
  if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET is not set");
  return scryptSync(process.env.AUTH_SECRET, salt, 32);
};

function seal(text: string) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(salt), iv);
  const body = Buffer.concat([c.update(gzipSync(Buffer.from(text))), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}

function open(file: Buffer) {
  const at = MAGIC.length;
  if (file.length < at + 44 || !file.subarray(0, at).equals(MAGIC)) throw new AppError("BACKUP_NOT_OURS");
  try {
    const d = createDecipheriv("aes-256-gcm", key(file.subarray(at, at + 16)), file.subarray(at + 16, at + 28));
    d.setAuthTag(file.subarray(at + 28, at + 44));
    return gunzipSync(Buffer.concat([d.update(file.subarray(at + 44)), d.final()])).toString();
  } catch {
    throw new AppError("BACKUP_DAMAGED");
  }
}

/** Tables in an order where every record comes after the records it points to. */
async function tables(tx: Tx) {
  const names = (await tx.$queryRaw<{ t: string }[]>`SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`).map((r) => r.t).filter((t) => t !== "_prisma_migrations");
  const links = await tx.$queryRaw<{ child: string; parent: string }[]>`
    SELECT c.relname::text AS child, p.relname::text AS parent FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_class p ON p.oid = k.confrelid
    WHERE k.contype = 'f' AND k.connamespace = 'public'::regnamespace AND k.conrelid <> k.confrelid`;
  const done: string[] = [];
  while (done.length < names.length) {
    const next = names.filter((n) => !done.includes(n) && links.every((l) => l.child !== n || done.includes(l.parent)));
    if (!next.length) throw new Error("Tables point at each other in a circle");
    done.push(...next);
  }
  return done;
}
const version = async (tx: Tx) => (await tx.$queryRaw<{ v: string }[]>`SELECT migration_name::text AS v FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name DESC LIMIT 1`)[0]?.v ?? "";

export async function createBackupFile() {
  return prisma.$transaction(
    async (tx) => {
      const names = (await tables(tx)).filter((t) => !SKIP.includes(t));
      const lines = [`#\t${await version(tx)}\t${new Date().toISOString()}`];
      let rows = 0;
      for (const t of names)
        for (let skip = 0; ; skip += BLOCK) {
          // Kept as the text the database wrote: reading amounts as JavaScript numbers could change them.
          const [r] = await tx.$queryRawUnsafe<{ n: number; body: string | null }[]>(`SELECT count(*)::int AS n, jsonb_agg(to_jsonb(x))::text AS body FROM (SELECT * FROM "${t}" ORDER BY id LIMIT ${BLOCK} OFFSET ${skip}) x`);
          if (!r.n) break;
          lines.push(`${t}\t${r.n}\t${r.body}`);
          rows += r.n;
          if (r.n < BLOCK) break;
        }
      return { data: seal(lines.join("\n")), rows };
    },
    { isolationLevel: "RepeatableRead", timeout: 120_000, maxWait: 15_000 },
  );
}

export async function backupNow(type: "MANUAL" | "AUTOMATIC" | "BEFORE_RESTORE", by: Actor | null) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const fileName = `cwms-${stamp}.cwmsbackup`;
  const job = await prisma.backup.create({ data: { backupType: type, fileName, createdById: by?.id } });
  try {
    const { data, rows } = await createBackupFile();
    const storageKey = `backups/${job.id}/${fileName}`;
    await saveFile(storageKey, data, "application/octet-stream");
    const done = await prisma.backup.update({ where: { id: job.id }, data: { status: "COMPLETED", storageKey, storageLocation: storageName(), fileSize: data.length, rowCount: rows, checksum: createHash("sha256").update(data).digest("hex"), completedAt: new Date() } });
    await transaction((tx) => audit(tx, by, { action: "BACKUP", entityType: "backup", entityId: job.id, label: fileName }));
    return done;
  } catch (e) {
    const code = e instanceof AppError ? e.code : "UNEXPECTED";
    await prisma.backup.update({ where: { id: job.id }, data: { status: "FAILED", message: code, completedAt: new Date() } });
    await transaction((tx) => notifyAdmins(tx, { type: "SYSTEM", title: "note.backupFailed", link: "/settings/backup" }));
    throw e;
  }
}

export async function readBackup(id: string) {
  const b = await prisma.backup.findUnique({ where: { id } });
  const data = b?.storageKey ? await readStored(b.storageKey) : null;
  if (!b || !data) throw new AppError("NOT_FOUND");
  if (createHash("sha256").update(data).digest("hex") !== b.checksum) throw new AppError("BACKUP_DAMAGED");
  return { data, fileName: b.fileName };
}

class TestOnly extends Error {}
export type RestoreReport = { rows: number; tables: number; missingFiles: number; balanced: boolean; takenAt: string };

/**
 * Puts a backup back in one transaction. With `test` everything is done and checked for
 * real, and then undone, so a backup can be proven good without touching the live data.
 */
export async function restore(file: Buffer, by: Actor, test: boolean): Promise<RestoreReport> {
  const [head, ...lines] = open(file).split("\n");
  const [, madeWith, takenAt] = head.split("\t");
  let report: RestoreReport | undefined;
  try {
    await prisma.$transaction(
      async (tx) => {
        if (madeWith !== (await version(tx))) throw new AppError("BACKUP_OTHER_VERSION");
        const names = await tables(tx);
        const history = await tx.backup.findMany();
        await tx.$executeRawUnsafe(`TRUNCATE ${names.map((n) => `"${n}"`).join(", ")}`);
        const expected = new Map<string, number>();
        const blocks = lines.filter(Boolean).map((l) => {
          const a = l.indexOf("\t");
          const b = l.indexOf("\t", a + 1);
          return { table: l.slice(0, a), count: Number(l.slice(a + 1, b)), body: l.slice(b + 1) };
        });
        for (const t of names) {
          const of = blocks.filter((b) => b.table === t);
          if (!of.length) continue;
          // Tables that point at themselves are small and go in with one statement.
          const parts = ["categories", "accounts"].includes(t) ? [`[${of.map((b) => b.body.slice(1, -1)).join(",")}]`] : of.map((b) => b.body);
          for (const body of parts) await tx.$executeRawUnsafe(`INSERT INTO "${t}" SELECT * FROM jsonb_populate_recordset(NULL::"${t}", $1::jsonb)`, body);
          expected.set(t, of.reduce((n, b) => n + b.count, 0));
        }
        let rows = 0;
        for (const [t, n] of expected) {
          const [r] = await tx.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "${t}"`);
          if (r.n !== n) throw new AppError("BACKUP_DAMAGED");
          rows += n;
        }
        const people = new Set((await tx.user.findMany({ select: { id: true } })).map((u) => u.id));
        await tx.backup.createMany({ data: history.map((h) => ({ ...h, createdById: h.createdById && people.has(h.createdById) ? h.createdById : null })) });
        const files = await tx.attachment.findMany({ select: { storageKey: true } });
        let missingFiles = 0;
        for (let i = 0; i < files.length; i += 20) missingFiles += (await Promise.all(files.slice(i, i + 20).map((f) => fileExists(f.storageKey)))).filter((ok) => !ok).length;
        report = { rows, tables: expected.size, missingFiles, balanced: (await reconcile(tx)).ok, takenAt };
        // Checks that normally wait for the end of the transaction run now, so a test sees them too.
        await tx.$executeRawUnsafe("SET CONSTRAINTS ALL IMMEDIATE");
        await audit(tx, people.has(by.id) ? by : null, { action: "RESTORE", entityType: "backup", label: takenAt, after: { ...report, by: by.name } });
        if (test) throw new TestOnly();
      },
      { timeout: 280_000, maxWait: 15_000 },
    );
  } catch (e) {
    if (!(e instanceof TestOnly)) throw e;
  }
  return report!;
}

/** The nightly copy, and the removal of automatic copies past their time. */
export async function nightlyBackup() {
  await backupNow("AUTOMATIC", null);
  const { backupRetentionDays } = await getSettings();
  const old = await prisma.backup.findMany({ where: { backupType: "AUTOMATIC", createdAt: { lt: new Date(Date.now() - backupRetentionDays * 86_400_000) } } });
  for (const b of old) {
    if (b.storageKey) await deleteFile(b.storageKey);
    await prisma.backup.delete({ where: { id: b.id } });
  }
}
