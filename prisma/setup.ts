import { hashPassword } from "../src/lib/password";
import { PERMISSIONS, STAFF_DEFAULT } from "../src/lib/permissions";
import type { Tx } from "../src/lib/prisma";
import type { AccountType } from "../src/generated/prisma/client";

// code, Khmer, English, type, parent, posted to by the system
const ACCOUNTS: [string, string, string, AccountType, string | null, boolean][] = [
  ["1000", "ទ្រព្យសកម្ម", "Assets", "ASSET", null, false],
  ["1100", "សាច់ប្រាក់", "Cash", "ASSET", "1000", true],
  ["1200", "ធនាគារ", "Bank", "ASSET", "1000", true],
  ["1250", "គណនីត្រូវទទួលពីអតិថិជន", "Accounts Receivable", "ASSET", "1000", true],
  ["1300", "ស្តុកសម្ភារៈ", "Inventory Materials", "ASSET", "1000", true],
  ["1400", "ម៉ាស៊ីន និងឧបករណ៍ (ទ្រព្យថេរ)", "Equipment Fixed Assets", "ASSET", "1000", true],
  ["1490", "រំលស់បង្គរ", "Accumulated Depreciation", "ASSET", "1000", true],
  ["2000", "បំណុល", "Liabilities", "LIABILITY", null, false],
  ["2100", "គណនីត្រូវសងអ្នកផ្គត់ផ្គង់", "Accounts Payable", "LIABILITY", "2000", true],
  ["2200", "ពន្ធត្រូវបង់", "Tax Payable", "LIABILITY", "2000", true],
  ["3000", "មូលធន", "Equity", "EQUITY", null, false],
  ["3100", "សមតុល្យដើមគ្រា", "Opening Balance Equity", "EQUITY", "3000", true],
  ["3200", "ដើមទុនម្ចាស់", "Owner's Capital", "EQUITY", "3000", false],
  ["4000", "ចំណូល", "Income", "INCOME", null, false],
  ["4100", "ចំណូលពីការលក់", "Sales Income", "INCOME", "4000", true],
  ["4200", "ចំណូលផ្សេងៗ", "Other Income", "INCOME", "4000", true],
  ["5000", "ចំណាយសម្ភារៈគម្រោង", "Project Material Expense", "EXPENSE", null, true],
  ["5100", "ចំណាយជួសជុល", "Repair Expense", "EXPENSE", null, true],
  ["5200", "ចំណាយដឹកជញ្ជូន", "Transportation Expense", "EXPENSE", null, true],
  ["5300", "ចំណាយទូទៅ", "General Expense", "EXPENSE", null, true],
  ["5400", "លម្អៀងស្តុក", "Stock Differences", "EXPENSE", null, true],
  ["5500", "ថ្លៃដើមទំនិញលក់", "Cost of Goods Sold", "EXPENSE", null, true],
  ["5600", "ខាតពីការលក់ចេញទ្រព្យ", "Loss on Asset Disposal", "EXPENSE", null, true],
  ["6000", "ចំណាយរំលស់", "Depreciation Expense", "EXPENSE", null, true],
];
const UNITS = [["បាវ", "Bag", "bag"], ["គីឡូក្រាម", "Kilogram", "kg"], ["តោន", "Ton", "t"], ["ម៉ែត្រ", "Metre", "m"], ["ម៉ែត្រគូប", "Cubic metre", "m³"], ["ដើម", "Bar", "bar"], ["កំប៉ុង", "Can", "can"], ["ដុំ", "Piece", "pcs"], ["សន្លឹក", "Sheet", "sheet"], ["ប្រអប់", "Box", "box"], ["ដុំមូល", "Roll", "roll"], ["លីត្រ", "Litre", "L"]];
const CATEGORIES: [string, string, "MATERIAL" | "EQUIPMENT"][] = [
  ["ស៊ីម៉ងត៍ និងបេតុង", "Cement & Concrete", "MATERIAL"], ["ដែក", "Steel", "MATERIAL"], ["ខ្សាច់ និងថ្ម", "Sand & Stone", "MATERIAL"], ["ថ្នាំលាប", "Paint", "MATERIAL"],
  ["អគ្គិសនី", "Electrical", "MATERIAL"], ["ទឹក និងបំពង់", "Plumbing", "MATERIAL"], ["ឥដ្ឋ និងក្បឿង", "Bricks & Tiles", "MATERIAL"], ["ផ្សេងៗ", "Other Materials", "MATERIAL"],
  ["ឧបករណ៍អគ្គិសនី", "Power Tools", "EQUIPMENT"], ["ម៉ាស៊ីនភ្លើង", "Generators", "EQUIPMENT"], ["ម៉ាស៊ីនបូម", "Pumps", "EQUIPMENT"], ["ម៉ាស៊ីនផ្សារ", "Welding Machines", "EQUIPMENT"], ["គ្រឿងចក្រធុនធ្ងន់", "Heavy Machinery", "EQUIPMENT"], ["ឧបករណ៍ផ្សេងៗ", "Other Equipment", "EQUIPMENT"],
];
const EXPENSES = [["ដឹកជញ្ជូន", "Transportation", "5200"], ["ជួសជុល", "Repairs", "5100"], ["ការិយាល័យ និងទូទៅ", "Office & General", "5300"], ["ប្រេងឥន្ធនៈ", "Fuel", "5300"]];

/** The records the system cannot work without. Safe to run on every deployment: it only adds what is missing. */
export async function setup(tx: Tx) {
  const admin = await tx.role.upsert({ where: { name: "ADMIN" }, create: { name: "ADMIN", description: "Warehouse Manager" }, update: {} });
  const hadStaff = await tx.role.findUnique({ where: { name: "STAFF" } });
  const staff = hadStaff ?? (await tx.role.create({ data: { name: "STAFF", description: "Warehouse Controller" } }));
  for (const key of PERMISSIONS) {
    const known = await tx.permission.findUnique({ where: { permissionKey: key } });
    const p = known ?? (await tx.permission.create({ data: { permissionKey: key } }));
    await tx.rolePermission.upsert({ where: { roleId_permissionId: { roleId: admin.id, permissionId: p.id } }, create: { roleId: admin.id, permissionId: p.id }, update: {} });
    // What the administrator took away from staff stays away.
    if ((!known || !hadStaff) && STAFF_DEFAULT.includes(key)) await tx.rolePermission.upsert({ where: { roleId_permissionId: { roleId: staff.id, permissionId: p.id } }, create: { roleId: staff.id, permissionId: p.id }, update: {} });
  }
  if (!(await tx.warehouse.count())) await tx.warehouse.create({ data: { code: "WH-01", nameKh: "ឃ្លាំងកណ្តាល", nameEn: "Main Warehouse" } });
  for (const [code, nameKh, nameEn, accountType, parent, isSystem] of ACCOUNTS) {
    if (await tx.account.findUnique({ where: { code } })) continue;
    const parentId = parent ? (await tx.account.findUniqueOrThrow({ where: { code: parent } })).id : null;
    await tx.account.create({ data: { code, nameKh, nameEn, accountType, parentId, isSystem, isHeader: code.endsWith("000") && !isSystem } });
  }
  const account = async (code: string) => (await tx.account.findUniqueOrThrow({ where: { code } })).id;
  if (!(await tx.cashBankAccount.count())) {
    await tx.cashBankAccount.create({ data: { name: "Cash USD", accountId: await account("1100") } });
    await tx.cashBankAccount.create({ data: { name: "Bank USD", accountId: await account("1200") } });
  }
  if (!(await tx.unit.count())) await tx.unit.createMany({ data: UNITS.map(([nameKh, nameEn, symbol]) => ({ nameKh, nameEn, symbol })) });
  if (!(await tx.category.count())) await tx.category.createMany({ data: CATEGORIES.map(([nameKh, nameEn, categoryType]) => ({ nameKh, nameEn, categoryType })) });
  if (!(await tx.expenseCategory.count())) for (const [nameKh, nameEn, code] of EXPENSES) await tx.expenseCategory.create({ data: { nameKh, nameEn, accountId: await account(code) } });
}

/** Optional: creates the first administrator from the environment. Without it, the first visit shows a set-up page. */
export async function firstAdmin(tx: Tx, username?: string, password?: string) {
  if (!username || !password || (await tx.user.count())) return;
  const role = await tx.role.findUniqueOrThrow({ where: { name: "ADMIN" } });
  await tx.user.create({ data: { name: username, username: username.toLowerCase(), passwordHash: await hashPassword(password), roleId: role.id } });
}
