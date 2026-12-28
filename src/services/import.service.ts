import "server-only";
import { readSheet } from "read-excel-file/node";
import { AppError, type Params } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";
import { prisma, transaction, type Tx } from "@/lib/prisma";
import type { T } from "@/lib/translate";
import { isoDate, today } from "@/lib/utils";
import { parseFields } from "@/lib/validations";
import { OPENING_STOCK } from "@/modules/inventory/documents";
import { MASTERS } from "@/modules/masters";
import type { FieldDef } from "@/types/defs";
import { saveDocument, submitDocument, type User } from "./approval.service";
import { audit } from "./audit.service";
import { saveMaster } from "./edit-request.service";
import { splitSerials } from "./equipment.service";

export const IMPORTS = ["materials", "equipment", "opening", "suppliers", "customers", "projects"] as const;
export type ImportType = (typeof IMPORTS)[number];
type Source = { fields: FieldDef[]; permission: Permission; example: Record<string, string | number> };

const pick = (fields: FieldDef[], ...names: string[]) => names.map((n) => ({ ...fields.find((f) => f.name === n)!, showIf: undefined }));
const open = OPENING_STOCK.items!;
export const SOURCES: Record<ImportType, Source> = {
  materials: { fields: pick(MASTERS.material.fields, "code", "nameKh", "nameEn", "categoryId", "unitId", "brand", "minStock", "reorderLevel", "salePrice", "description"), permission: "master.create", example: { code: "", nameKh: "ស៊ីម៉ងត៍ K-Cement", nameEn: "K-Cement 50kg", categoryId: "Cement & Concrete", unitId: "bag", brand: "K-Cement", minStock: 50, reorderLevel: 100, salePrice: 6, description: "" } },
  equipment: {
    fields: [{ ...pick(open, "equipmentCode")[0], label: "f.code" }, ...pick(open, "nameKh", "nameEn", "categoryId", "brand", "model"), { ...pick(open, "serialNumbers")[0], label: "f.serialNumber", max: 80 }, ...pick(open, "condition", "equipmentStatus", "holder"), { ...pick(open, "unitCost")[0], label: "f.purchasePrice" }],
    permission: "opening.create", example: { equipmentCode: "", nameKh: "ស្វានដៃ", nameEn: "Bosch Drill", categoryId: "Power Tools", brand: "Bosch", model: "GSB 13", serialNumbers: "SN-1001", condition: "GOOD", equipmentStatus: "AVAILABLE", holder: "", unitCost: 150 },
  },
  opening: { fields: pick(open, "materialId", "quantity", "unitCost"), permission: "opening.create", example: { materialId: "MAT-00001", quantity: 500, unitCost: 5 } },
  suppliers: { fields: pick(MASTERS.supplier.fields, "code", "name", "contactPerson", "phone", "email", "taxNumber", "address"), permission: "master.create", example: { code: "", name: "Mekong Building Supply", contactPerson: "", phone: "012 000 000", email: "", taxNumber: "", address: "Phnom Penh" } },
  customers: { fields: pick(MASTERS.customer.fields, "code", "name", "contactPerson", "phone", "email", "taxNumber", "address"), permission: "sale.create", example: { code: "", name: "Sok Construction", contactPerson: "", phone: "012 000 000", email: "", taxNumber: "", address: "Phnom Penh" } },
  projects: { fields: pick(MASTERS.project.fields, "code", "nameKh", "nameEn", "customerName", "location", "managerName", "siteEngineer", "startDate", "endDate", "contractValue"), permission: "master.create", example: { code: "", nameKh: "គម្រោង ក", nameEn: "Project A", customerName: "", location: "Phnom Penh", managerName: "", siteEngineer: "", startDate: today(), endDate: "", contractValue: 100000 } },
};

export type ImportRow = { line: number; values: Record<string, string>; error?: { code: string; params: Params } };
const MAX_ROWS = 1000;
const fold = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** Reads the file and checks every row, without saving anything but the result of the check. */
export async function checkImport(type: ImportType, fileName: string, file: Buffer, user: User, t: T) {
  const source = SOURCES[type];
  if (!source) throw new AppError("NOT_FOUND");
  if (!can(user, "import.use") || !can(user, source.permission)) throw new AppError("FORBIDDEN");
  const sheet = await readSheet(file).catch(() => {
    throw new AppError("NOT_EXCEL");
  });
  // The heading row is found by its texts, in either language, so extra lines above it do no harm.
  const names = (f: FieldDef) => [f.name, t(f.label ?? `f.${f.name}`), ...HEADINGS(f)].map(fold);
  const at = sheet.slice(0, 15).findIndex((r) => source.fields.filter((f) => f.required).every((f) => r.some((c) => names(f).includes(fold(String(c ?? "").replace("*", ""))))));
  if (at < 0) throw new AppError("IMPORT_HEADINGS");
  const column = new Map(source.fields.map((f) => [f.name, sheet[at].findIndex((c) => names(f).includes(fold(String(c ?? "").replace("*", ""))))]));
  const body = sheet.slice(at + 1).map((r, i) => ({ cells: r, line: at + i + 2 })).filter((r) => r.cells.some((c) => c !== null && String(c).trim() !== ""));
  if (!body.length) throw new AppError("IMPORT_EMPTY");
  if (body.length > MAX_ROWS) throw new AppError("TOO_MANY_LINES", { max: MAX_ROWS });

  const known = await references();
  const seen = new Map<string, number>();
  const rows: ImportRow[] = body.map(({ cells, line }) => {
    const values: Record<string, string> = {};
    let error: ImportRow["error"];
    const fail = (code: string, params: Params = {}) => (error ??= { code, params });
    for (const f of source.fields) {
      const i = column.get(f.name)!;
      const raw = i < 0 ? null : (cells[i] as unknown);
      let v = raw === null || raw === undefined ? "" : raw instanceof Date ? isoDate(raw) : typeof raw === "number" ? String(Number(raw.toFixed(6))) : String(raw).trim();
      if (v && f.type === "lookup") {
        const id = known(f.lookup!, v);
        if (!id) fail("IMPORT_UNKNOWN", { field: `@${f.label ?? `f.${f.name}`}`, value: v.slice(0, 60) });
        v = id ?? v;
      }
      if (v && f.type === "select") {
        const hit = f.options!.values.find((o) => fold(o) === fold(v) || fold(t(`${f.options!.prefix}.${o}`)) === fold(v));
        v = hit ?? v;
      }
      values[f.name] = v;
    }
    if (!error) {
      try {
        parseFields(source.fields, values);
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        fail(e.code, e.params);
      }
    }
    // The same code or serial twice in the file, or already in the system.
    for (const [kind, v] of [["code", values.code ?? values.equipmentCode], ["serial", values.serialNumbers], ["material", type === "opening" ? values.materialId : ""]] as const) {
      if (!v) continue;
      const k = `${kind}:${fold(v)}`;
      const code = kind === "material" ? (body.find((b) => b.line === line)!.cells[column.get("materialId")!] as string) : v;
      if (seen.has(k)) fail("IMPORT_TWICE", { value: String(code), line: seen.get(k)! });
      else seen.set(k, line);
      if (known(`used:${type}:${kind}`, v)) fail("IMPORT_EXISTS", { value: String(code) });
    }
    if (type === "equipment" && splitSerials(values.serialNumbers).length > 1) fail("IMPORT_ONE_SERIAL");
    if (type === "equipment" && values.equipmentStatus === "IN_USE" && !values.holder) fail("REQUIRED", { field: "@f.holder" });
    return { line, values, error };
  });
  const bad = rows.filter((r) => r.error).length;
  return prisma.importJob.create({ data: { fileName: fileName.slice(0, 200), importType: type, uploadedById: user.id, totalRows: rows.length, successRows: rows.length - bad, failedRows: bad, rows: rows as unknown as object } });
}

import en from "@/i18n/en.json";
import km from "@/i18n/km.json";
const HEADINGS = (f: FieldDef) => [en, km].map((x) => (x as Record<string, string>)[f.label ?? `f.${f.name}`] ?? "");

/** Names and codes of everything an import may point to, looked up in memory instead of once per row. */
async function references() {
  const [materials, categories, units, projects, equipment, suppliers, customers, openings] = await Promise.all([
    prisma.material.findMany({ select: { id: true, code: true } }), prisma.category.findMany(), prisma.unit.findMany(), prisma.project.findMany({ select: { id: true, code: true, nameEn: true, nameKh: true } }),
    prisma.equipment.findMany({ select: { code: true, serialNumber: true } }), prisma.supplier.findMany({ select: { code: true } }), prisma.customer.findMany({ select: { code: true } }),
    prisma.openingStockItem.findMany({ where: { materialId: { not: null }, parent: { status: { in: ["APPROVED", "PENDING"] } } }, select: { materialId: true } }),
  ]);
  const maps: Record<string, Map<string, string>> = {
    material: new Map(materials.map((m) => [fold(m.code), m.id])),
    materialCategory: new Map(categories.filter((c) => c.categoryType === "MATERIAL").flatMap((c) => [[fold(c.nameEn), c.id], [fold(c.nameKh), c.id]])),
    equipmentCategory: new Map(categories.filter((c) => c.categoryType === "EQUIPMENT").flatMap((c) => [[fold(c.nameEn), c.id], [fold(c.nameKh), c.id]])),
    unit: new Map(units.flatMap((u) => [[fold(u.symbol), u.id], [fold(u.nameEn), u.id], [fold(u.nameKh), u.id]])),
    project: new Map(projects.flatMap((p) => [[fold(p.code), p.id], [fold(p.nameEn), p.id], [fold(p.nameKh), p.id]])),
    "used:materials:code": new Map(materials.map((m) => [fold(m.code), "1"])),
    "used:equipment:code": new Map(equipment.map((e) => [fold(e.code), "1"])),
    "used:equipment:serial": new Map(equipment.filter((e) => e.serialNumber).map((e) => [fold(e.serialNumber), "1"])),
    "used:suppliers:code": new Map(suppliers.map((s) => [fold(s.code), "1"])),
    "used:customers:code": new Map(customers.map((s) => [fold(s.code), "1"])),
    "used:projects:code": new Map(projects.map((p) => [fold(p.code), "1"])),
    "used:opening:material": new Map(openings.map((o) => [fold(o.materialId), "1"])),
  };
  return (kind: string, v: string) => maps[kind]?.get(fold(v));
}

/** Saves the good rows. Opening stock and machines become one document that waits for approval. */
export async function confirmImport(jobId: string, user: User) {
  return transaction(async (tx: Tx) => {
    await tx.$queryRaw`SELECT id::text FROM import_jobs WHERE id = ${jobId}::uuid FOR UPDATE`;
    const job = await tx.importJob.findUnique({ where: { id: jobId } });
    if (!job || job.uploadedById !== user.id) throw new AppError("NOT_FOUND");
    if (job.status !== "VALIDATED") throw new AppError("ALREADY_DONE");
    const type = job.importType as ImportType;
    const good = (job.rows as unknown as ImportRow[]).filter((r) => !r.error);
    if (!good.length) throw new AppError("IMPORT_NOTHING");
    let link = `/${type === "customers" ? "sales/customers" : type}`;
    if (type === "opening" || type === "equipment") {
      const items = good.map((r) => (type === "opening" ? { itemType: "MATERIAL", ...r.values } : { itemType: "EQUIPMENT", quantity: "1", ...r.values }));
      // A document holds at most 500 lines.
      for (let i = 0; i < items.length; i += 500) {
        const doc = await saveDocument(tx, { type: "OPENING_STOCK", header: { docDate: today(), notes: job.fileName }, items: items.slice(i, i + 500) }, user);
        await submitDocument(tx, "OPENING_STOCK", doc.id, user);
        link = `/warehouse/opening/${doc.id}`;
      }
    } else for (const r of good) await saveMaster(tx, { key: type.slice(0, -1) as "material", values: { ...r.values, status: "ACTIVE", projectStatus: "ACTIVE" } }, user);
    await tx.importJob.update({ where: { id: jobId }, data: { status: "COMPLETED" } });
    await audit(tx, user, { action: "IMPORT", entityType: "importJob", entityId: jobId, label: job.fileName, after: { type, saved: good.length, refused: job.failedRows } });
    return { saved: good.length, link };
  });
}
