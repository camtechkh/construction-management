import "server-only";
import { can, type SessionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { available } from "@/lib/calculations";
import { formatDate, formatMoney, formatNumber } from "@/lib/utils";
import type { T } from "@/lib/translate";
import type { LookupKey } from "@/types/defs";

export type Option = { value: string; label: string; sub?: string; extra?: Record<string, string | string[]> };

const like = (q: string, ...fields: string[]) => (q ? { OR: fields.map((f) => f.split(".").reduceRight<object>((inner, k) => ({ [k]: inner }), { contains: q, mode: "insensitive" })) } : {});
const TAKE = 30;

/** The choices of a search box. `id` asks for one record, to show what a saved form points to. */
export async function lookup(key: LookupKey, q: string, user: SessionUser, t: T, id?: string): Promise<Option[]> {
  const active = id ? {} : { status: "ACTIVE" as const };
  const pick = id ? { id } : {};
  const take = TAKE;
  switch (key) {
    case "material": {
      const rows = await prisma.material.findMany({ where: { ...pick, ...active, ...like(q, "code", "nameKh", "nameEn", "brand") }, include: { unit: true, balances: true }, orderBy: { code: "asc" }, take });
      return rows.map((m) => {
        const b = m.balances[0];
        const free = b ? available(b.quantityOnHand, b.reservedQuantity).toString() : "0";
        return { value: m.id, label: `${m.code} ${t.nameOf(m)}`, sub: `${t("f.available")}: ${formatNumber(free)} ${m.unit.symbol}`, extra: { unit: m.unit.symbol, available: free, onHand: b?.quantityOnHand.toString() ?? "0", unitPrice: m.salePrice.toString() } };
      });
    }
    case "equipment":
    case "equipmentAvailable":
    case "equipmentInStore": {
      const status = id || key === "equipment" ? {} : { status: { in: key === "equipmentAvailable" ? (["AVAILABLE", "RESERVED"] as const) : (["AVAILABLE", "UNDER_REPAIR", "DAMAGED"] as const) } };
      const rows = await prisma.equipment.findMany({ where: { ...pick, ...(status as object), ...like(q, "code", "nameKh", "nameEn", "serialNumber", "brand") }, orderBy: { code: "asc" }, take });
      return rows.map((e) => ({ value: e.id, label: `${e.code} ${t.nameOf(e)}`, sub: [e.brand, e.serialNumber, t(`status.${e.status}`)].filter(Boolean).join(" · ") }));
    }
    case "supplier":
      return (await prisma.supplier.findMany({ where: { ...pick, ...active, ...like(q, "code", "name", "phone") }, orderBy: { name: "asc" }, take })).map((s) => ({ value: s.id, label: s.name, sub: [s.code, s.phone].filter(Boolean).join(" · ") }));
    case "customer":
      return (await prisma.customer.findMany({ where: { ...pick, ...active, ...like(q, "code", "name", "phone") }, orderBy: { name: "asc" }, take })).map((s) => ({ value: s.id, label: s.name, sub: [s.code, s.phone].filter(Boolean).join(" · ") }));
    case "project":
      return (await prisma.project.findMany({ where: { ...pick, ...active, ...(!id && { projectStatus: { notIn: ["COMPLETED", "CANCELLED"] } }), ...like(q, "code", "nameKh", "nameEn") }, orderBy: { code: "asc" }, take })).map((p) => ({ value: p.id, label: t.nameOf(p), sub: p.code }));
    case "category":
    case "materialCategory":
    case "equipmentCategory": {
      const type = key === "category" ? {} : { categoryType: key === "materialCategory" ? ("MATERIAL" as const) : ("EQUIPMENT" as const) };
      return (await prisma.category.findMany({ where: { ...pick, ...active, ...(id ? {} : type), ...like(q, "nameKh", "nameEn") }, orderBy: { nameEn: "asc" }, take })).map((c) => ({ value: c.id, label: t.nameOf(c), sub: t(`itemType.${c.categoryType}`) }));
    }
    case "unit":
      return (await prisma.unit.findMany({ where: { ...pick, ...active, ...like(q, "nameKh", "nameEn", "symbol") }, orderBy: { nameEn: "asc" }, take })).map((u) => ({ value: u.id, label: t.nameOf(u), sub: u.symbol }));
    case "location":
      return (await prisma.warehouseLocation.findMany({ where: { ...pick, ...active, ...like(q, "binCode", "zone") }, orderBy: { binCode: "asc" }, take })).map((l) => ({ value: l.id, label: l.binCode, sub: [l.zone, l.rack, l.shelf].filter(Boolean).join(" · ") }));
    case "purchaseRequest":
      return (await prisma.purchaseRequest.findMany({ where: { ...pick, ...(!id && { status: "APPROVED" }), ...like(q, "docNo") }, include: { project: true }, orderBy: { docNo: "desc" }, take })).map((r) => ({ value: r.id, label: r.docNo, sub: [formatDate(r.docDate), t.nameOf(r.project)].filter(Boolean).join(" · ") }));
    case "purchaseOrder":
      return (await prisma.purchaseOrder.findMany({ where: { ...pick, ...(!id && { status: { in: ["APPROVED", "PARTIALLY_RECEIVED"] } }), ...like(q, "docNo", "supplier.name") }, include: { supplier: true }, orderBy: { docNo: "desc" }, take })).map((r) => ({ value: r.id, label: r.docNo, sub: `${r.supplier.name} · ${formatMoney(r.total, r.currency)}` }));
    case "goodsReceipt":
      return (await prisma.goodsReceipt.findMany({ where: { ...pick, ...(!id && { status: "APPROVED" }), ...like(q, "docNo", "supplier.name", "supplierInvoiceNo") }, include: { supplier: true }, orderBy: { docNo: "desc" }, take })).map((r) => ({ value: r.id, label: r.docNo, sub: `${r.supplier.name} · ${formatDate(r.docDate)}` }));
    case "reservation":
      return (await prisma.stockReservation.findMany({ where: { ...pick, ...(!id && { status: { in: ["APPROVED", "PARTIALLY_ISSUED"] } }), ...like(q, "docNo", "project.nameKh", "project.nameEn") }, include: { project: true }, orderBy: { docNo: "desc" }, take })).map((r) => ({ value: r.id, label: r.docNo, sub: t.nameOf(r.project) }));
    case "supplierInvoice":
      return (await prisma.supplierInvoice.findMany({ where: { ...pick, ...(!id && { status: { in: ["UNPAID", "PARTIAL"] } }), ...like(q, "invoiceNo", "sourceNo", "supplier.name") }, include: { supplier: true }, orderBy: { invoiceDate: "asc" }, take })).map((r) => ({ value: r.id, label: `${r.invoiceNo} ${r.supplier.name}`, sub: `${t("f.balance")}: ${formatMoney(r.balance)}` }));
    case "customerInvoice":
      return (await prisma.customerReceivable.findMany({ where: { ...pick, ...(!id && { status: "APPROVED", balance: { gt: 0 } }), ...like(q, "docNo", "customerName") }, orderBy: { docDate: "asc" }, take })).map((r) => ({ value: r.id, label: `${r.docNo} ${r.customerName}`, sub: `${t("f.balance")}: ${formatMoney(r.balance)}` }));
    case "assignment":
      return (await prisma.equipmentAssignment.findMany({ where: { ...pick, ...(!id && { status: "ACTIVE" }), ...like(q, "assignmentNo", "issuedTo", "equipment.code", "equipment.nameKh", "equipment.nameEn") }, include: { equipment: true, accessoryMovements: { include: { accessory: true } } }, orderBy: { assignmentNo: "desc" }, take })).map((a) => ({
        value: a.id, label: `${a.equipment.code} ${t.nameOf(a.equipment)}`, sub: `${a.issuedTo} · ${formatDate(a.issueDate)}`, extra: { accessories: a.accessoryMovements.map((m) => m.accessory.accessoryName), note: a.accessoriesNote ?? "" },
      }));
    case "cashAccount":
      return (await prisma.cashBankAccount.findMany({ where: { ...pick, ...active, ...like(q, "name", "bankName") }, orderBy: { name: "asc" }, take })).map((c) => ({ value: c.id, label: c.name, sub: [c.bankName, c.currency].filter(Boolean).join(" · "), extra: { currency: c.currency } }));
    case "expenseCategory":
      return (await prisma.expenseCategory.findMany({ where: { ...pick, ...active, ...like(q, "nameKh", "nameEn") }, orderBy: { nameEn: "asc" }, take })).map((c) => ({ value: c.id, label: t.nameOf(c) }));
    case "account":
    case "accountAny":
      if (!can(user, "accounting.view")) return [];
      return (await prisma.account.findMany({ where: { ...pick, ...active, ...(key === "account" && !id && { isHeader: false }), ...like(q, "code", "nameKh", "nameEn") }, orderBy: { code: "asc" }, take: 60 })).map((a) => ({ value: a.id, label: `${a.code} ${t.nameOf(a)}`, sub: t(`accountType.${a.accountType}`) }));
    default:
      return [];
  }
}
