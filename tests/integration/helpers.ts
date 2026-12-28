import { PERMISSIONS, STAFF_DEFAULT } from "@/lib/permissions";
import { AppError } from "@/lib/errors";
import { prisma, transaction, type Tx } from "@/lib/prisma";
import { today } from "@/lib/utils";
import { decide, saveDocument, submitDocument, type User } from "@/services/approval.service";
import type { DocKey } from "@/types/defs";
import { expect } from "vitest";
import { setup } from "../../prisma/setup";

export let admin: User;
export let staff: User;

export async function reset() {
  const tables = await prisma.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((x) => `"${x.t}"`).join(",")} CASCADE`);
  await transaction(setup);
  const make = async (name: "ADMIN" | "STAFF"): Promise<User> => {
    const role = await prisma.role.findUniqueOrThrow({ where: { name } });
    const u = await prisma.user.create({ data: { name, username: name.toLowerCase(), passwordHash: "x", roleId: role.id } });
    return { id: u.id, name, username: u.username, role: name, permissions: [...(name === "ADMIN" ? PERMISSIONS : STAFF_DEFAULT)] };
  };
  admin = await make("ADMIN");
  staff = await make("STAFF");
}

export const id = {
  category: async (type: "MATERIAL" | "EQUIPMENT") => (await prisma.category.findFirstOrThrow({ where: { categoryType: type } })).id,
  unit: async () => (await prisma.unit.findFirstOrThrow()).id,
  bank: async () => (await prisma.cashBankAccount.findFirstOrThrow({ where: { name: "Bank USD" } })).id,
  account: async (code: string) => (await prisma.account.findUniqueOrThrow({ where: { code } })).id,
};

export const material = async (nameEn = "Cement", more = {}) => prisma.material.create({ data: { code: `T-${nameEn}`, nameKh: nameEn, nameEn, categoryId: await id.category("MATERIAL"), unitId: await id.unit(), ...more } });
export const supplier = () => prisma.supplier.create({ data: { code: "SUP-1", name: "Supplier" } });
export const project = () => prisma.project.create({ data: { code: "PRJ-1", nameKh: "A", nameEn: "Project A" } });

export async function pending(type: DocKey, header: object, items?: object[], user = staff) {
  return transaction(async (tx) => {
    const doc = await saveDocument(tx, { type, header: { docDate: today(), currency: "USD", ...header }, items }, user);
    return { doc, approval: await submitDocument(tx, type, doc.id, user) };
  });
}
export const approve = (approvalId: string, more = {}) => transaction((tx) => decide(tx, { approvalId, approve: true, ...more }, admin));
export const reject = (approvalId: string) => transaction((tx) => decide(tx, { approvalId, approve: false, comment: "no" }, admin));
export async function approved(type: DocKey, header: object, items?: object[]) {
  const p = await pending(type, header, items);
  await approve(p.approval.id);
  return p.doc;
}
export const run = <T,>(fn: (tx: Tx) => Promise<T>) => transaction(fn);

export async function fails(promise: Promise<unknown>, code: string) {
  const e = await promise.then(() => null, (x) => x);
  expect(e, `should fail with ${code}`).toBeInstanceOf(AppError);
  expect((e as AppError).code).toBe(code);
}

export async function stock(materialId: string) {
  const b = await prisma.materialBalance.findFirst({ where: { materialId } });
  return { onHand: Number(b?.quantityOnHand ?? 0), reserved: Number(b?.reservedQuantity ?? 0), value: Number(b?.totalValue ?? 0), average: Number(b?.averageCost ?? 0) };
}
export async function ledger(code: string) {
  const r = await prisma.journalLine.aggregate({ _sum: { baseDebit: true, baseCredit: true }, where: { account: { code }, parent: { status: { in: ["POSTED", "REVERSED"] } } } });
  return Number(r._sum.baseDebit ?? 0) - Number(r._sum.baseCredit ?? 0);
}
