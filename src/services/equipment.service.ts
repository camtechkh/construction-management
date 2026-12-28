import { randomBytes } from "node:crypto";
import type Decimal from "decimal.js";
import type { EquipmentCondition, EquipmentStatus } from "@/generated/prisma/client";
import { splitEvenly } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/prisma";
import { addFixedAsset } from "./accounting.service";
import type { Actor } from "./audit.service";
import { nextCode } from "./numbering.service";

type NewUnits = {
  nameKh: string | null; nameEn: string | null; categoryId: string | null; brand?: string | null; model?: string | null; condition: EquipmentCondition;
  quantity: number; serialNumbers?: string | null; code?: string | null; status?: EquipmentStatus; holder?: string | null; projectId?: string | null; supplierId?: string | null; locationId?: string | null;
};

export const splitSerials = (s?: string | null) => (s ?? "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

/** Checked when the form is saved, so a mistake shows before the document goes for approval. */
export async function checkUnits(tx: Tx, line: { quantity?: unknown; serialNumbers?: unknown; equipmentCode?: unknown }, n: number) {
  const count = Number(line.quantity);
  if (!Number.isInteger(count) || count > 500) throw new AppError("LINE_WHOLE_UNITS", { line: n }, `items.${n - 1}.quantity`);
  const serials = splitSerials(line.serialNumbers as string | null);
  if (serials.length && serials.length !== count) throw new AppError("LINE_SERIAL_COUNT", { line: n, count, given: serials.length }, `items.${n - 1}.serialNumbers`);
  if (new Set(serials).size !== serials.length) throw new AppError("LINE_SERIAL_REPEATED", { line: n }, `items.${n - 1}.serialNumbers`);
  const used = serials.length ? await tx.equipment.findFirst({ where: { serialNumber: { in: serials } } }) : null;
  if (used) throw new AppError("LINE_SERIAL_USED", { line: n, serial: used.serialNumber!, code: used.code }, `items.${n - 1}.serialNumbers`);
  if (line.equipmentCode) {
    if (count !== 1) throw new AppError("LINE_CODE_ONE_UNIT", { line: n }, `items.${n - 1}.equipmentCode`);
    if (await tx.equipment.findUnique({ where: { code: line.equipmentCode as string } })) throw new AppError("LINE_CODE_USED", { line: n, code: line.equipmentCode as string }, `items.${n - 1}.equipmentCode`);
  }
}

/** One record, one code, one QR token and one entry in the asset register for every physical unit. */
export async function registerUnits(tx: Tx, u: NewUnits, value: Decimal, date: Date, actor: Actor) {
  const serials = splitSerials(u.serialNumbers);
  const made = [];
  for (const [i, price] of splitEvenly(value, u.quantity).entries()) {
    const code = u.code || (await nextCode(tx, "EQ", (code) => tx.equipment.findUnique({ where: { code } })));
    const e = await tx.equipment.create({
      data: {
        code, nameKh: u.nameKh!, nameEn: u.nameEn!, categoryId: u.categoryId!, brand: u.brand, model: u.model, serialNumber: serials[i] ?? null, purchaseDate: date, purchasePrice: price, supplierId: u.supplierId,
        condition: u.condition, status: u.status ?? "AVAILABLE", currentHolder: u.holder, currentProjectId: u.projectId, createdById: actor.id,
      },
    });
    await tx.qrCode.create({ data: { entityType: "equipment", entityId: e.id, qrToken: randomBytes(24).toString("base64url") } });
    await addFixedAsset(tx, e, price, date);
    made.push(e);
  }
  return made;
}

/** The unit row, locked: a machine cannot be handed to two people at the same moment. */
export async function lockEquipment(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id::text FROM equipment WHERE id = ${id}::uuid FOR UPDATE`;
  const e = await tx.equipment.findUnique({ where: { id } });
  if (!e) throw new AppError("BAD_CHOICE", { field: "@f.equipmentId" });
  return e;
}

export async function assertStatus(tx: Tx, id: string, allowed: EquipmentStatus[]) {
  const e = await lockEquipment(tx, id);
  if (!allowed.includes(e.status)) throw new AppError("EQUIPMENT_STATUS", { code: e.code, status: `@status.${e.status}` }, "items");
  return e;
}
