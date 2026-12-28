import { describe, expect, it } from "vitest";
import { D, documentTotals, isBalanced, lineTotal, monthlyDepreciation, splitEvenly, stockIn, stockOut, toBase, ZERO } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { ADMIN_ONLY, can, PERMISSIONS, STAFF_DEFAULT } from "@/lib/permissions";
import { translator } from "@/lib/translate";
import { addDays, formatDate, formatMoney, isIsoDate } from "@/lib/utils";
import { parseFields } from "@/lib/validations";
import type { FieldDef } from "@/types/defs";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : e;
  }
};

describe("weighted average cost", () => {
  it("mixes old and new prices and never loses a cent", () => {
    let b = { onHand: ZERO, value: ZERO };
    b = stockIn(b, 100, 500);
    b = stockIn(b, 50, 300);
    expect(b.onHand.toNumber()).toBe(150);
    expect(b.value.toNumber()).toBe(800);
    let out = ZERO;
    for (let i = 0; i < 150; i++) {
      const r = stockOut(b, 1) as unknown as { balance?: typeof b; value: typeof ZERO; onHand?: typeof ZERO };
      const next = (r.balance ?? r) as typeof b;
      out = out.plus(b.value.minus(next.value));
      b = next;
    }
    expect(b.onHand.toNumber()).toBe(0);
    expect(b.value.toNumber()).toBe(0);
    expect(out.toNumber()).toBe(800);
  });
});

describe("amounts", () => {
  it("adds up lines with discount and tax", () => {
    expect(D(lineTotal({ quantity: "3", unitCost: "1.5", discount: "0.5", tax: "0.4" })).toNumber()).toBe(4.4);
    const totals = documentTotals([{ quantity: 2, unitCost: 10, discount: 1, tax: 2 }, { quantity: 1, unitCost: "0.1" }]);
    expect(D(totals.total).toNumber()).toBe(21.1);
  });
  it("turns riel into dollars", () => expect(toBase(410000, "KHR", 4100).toNumber()).toBe(100));
  it("splits a total without losing the rest", () => {
    const parts = splitEvenly(100, 3).map((x) => x.toNumber());
    expect(parts.reduce((a, b) => Math.round((a + b) * 100) / 100, 0)).toBe(100);
  });
  it("stops depreciating at the residual value", () => {
    expect(monthlyDepreciation({ cost: 1200, residual: 0, months: 12, accumulated: 0 }).toNumber()).toBe(100);
    expect(monthlyDepreciation({ cost: 1200, residual: 100, months: 12, accumulated: 1090 }).toNumber()).toBe(10);
    expect(monthlyDepreciation({ cost: 1200, residual: 100, months: 12, accumulated: 1100 }).toNumber()).toBe(0);
  });
  it("knows when a journal balances", () => {
    expect(isBalanced([{ baseDebit: "0.1", baseCredit: 0 }, { baseDebit: "0.2", baseCredit: 0 }, { baseDebit: 0, baseCredit: "0.3" }])).toBe(true);
    expect(isBalanced([{ baseDebit: 1, baseCredit: 0 }])).toBe(false);
  });
});

describe("what a form accepts", () => {
  const fields: FieldDef[] = [
    { name: "kind", type: "select", options: { prefix: "itemType", values: ["MATERIAL", "EQUIPMENT"] }, required: true },
    { name: "quantity", type: "number", places: 3, positive: true, required: true },
    { name: "serial", type: "text", required: true, showIf: { field: "kind", in: ["EQUIPMENT"] } },
    { name: "day", type: "date" },
  ];
  it("keeps only known, visible fields", () => {
    const v = parseFields(fields, { kind: "MATERIAL", quantity: "1,250.5", serial: "hidden", status: "APPROVED", day: "2026-12-28" });
    expect(v).toMatchObject({ kind: "MATERIAL", quantity: "1250.5", serial: null });
    expect(v).not.toHaveProperty("status");
  });
  it("explains what is wrong", () => {
    expect(code(() => parseFields(fields, { kind: "MATERIAL" }))).toBe("REQUIRED");
    expect(code(() => parseFields(fields, { kind: "MATERIAL", quantity: "-1" }))).toBe("BAD_NUMBER");
    expect(code(() => parseFields(fields, { kind: "MATERIAL", quantity: "0" }))).toBe("NOT_POSITIVE");
    expect(code(() => parseFields(fields, { kind: "EQUIPMENT", quantity: "1" }, "items.0.", 1))).toBe("LINE_REQUIRED");
    expect(code(() => parseFields(fields, { kind: "OTHER", quantity: "1" }))).toBe("BAD_CHOICE");
    expect(code(() => parseFields(fields, { kind: "MATERIAL", quantity: "1", day: "2026-02-30" }))).toBe("BAD_DATE");
  });
});

describe("people and words", () => {
  it("hides administrator rights from staff, even if they were granted by mistake", () => {
    const staff = { role: "STAFF" as const, permissions: [...PERMISSIONS] };
    for (const p of ADMIN_ONLY) expect(can(staff, p)).toBe(false);
    expect(STAFF_DEFAULT).not.toContain("cost.view");
  });
  it("keeps passwords as salted hashes", async () => {
    const [a, b] = await Promise.all([hashPassword("secret-word"), hashPassword("secret-word")]);
    expect(a).not.toBe(b);
    expect(await verifyPassword("secret-word", a)).toBe(true);
    expect(await verifyPassword("secret-worD", a)).toBe(false);
  });
  it("writes dates and money the way the company does", () => {
    expect(formatDate("2026-12-28")).toBe("28-Dec-2026");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(formatMoney(1234.5)).toContain("1,234.50");
  });
  it("shows a record in the chosen language and falls back to the other", () => {
    expect(translator("km").nameOf({ nameKh: "ស៊ីម៉ងត៍", nameEn: "Cement" })).toBe("ស៊ីម៉ងត៍");
    expect(translator("en").nameOf({ nameKh: "ស៊ីម៉ងត៍", nameEn: "" })).toBe("ស៊ីម៉ងត៍");
    expect(translator("en")("err.REQUIRED", { field: "@f.reason" })).toBe("Please fill in “Reason”.");
  });
});
