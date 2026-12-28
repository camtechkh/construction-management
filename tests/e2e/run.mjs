/*
 * Walks through the system in a real browser the way two people would use it.
 *
 *   1. Start the app on an EMPTY database (npm run db:migrate && npm run db:seed, npm run build, npm start).
 *   2. npx playwright install chromium   (once)
 *   3. E2E_URL=http://localhost:3000 npm run test:e2e
 *
 * It creates an administrator and sample data, so never point it at the real system.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.E2E_URL ?? "http://localhost:3000";
const OUT = path.join(process.cwd(), "test-results");
const words = JSON.parse(await readFile(new URL("../../src/i18n/en.json", import.meta.url), "utf8"));
const t = (key, vars = {}) => {
  if (!(key in words)) throw new Error(`No text ${key}`);
  return words[key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
};

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const problems = [];
let failed = 0;
let current;

async function person() {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  await context.addCookies([{ name: "lang", value: "en", url: BASE }]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()} ${m.text()}`));
  return page;
}
async function step(name, page, run) {
  current = page;
  try {
    await run(page);
    console.log(`  ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${String(e.message).split("\n").slice(0, 4).join("\n        ")}`);
    await current.screenshot({ path: path.join(OUT, `${name.replace(/\W+/g, "-")}.png`), fullPage: true }).catch(() => {});
  }
}
const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};
const field = (scope, key) => scope.getByLabel(new RegExp(`^${t(key).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\s*\\*?$`)).first();
async function pick(page, scope, key, search) {
  const input = field(scope, key);
  await input.click();
  await input.fill(search);
  await page.getByRole("listbox").getByRole("option").filter({ hasText: search }).first().click();
}
const button = (scope, key, vars) => scope.getByRole("button", { name: t(key, vars), exact: true }).first();
const line = (page, n) => page.locator("form fieldset").nth(n - 1);
const saved = (page, route) => page.waitForURL(new RegExp(`${route}/[0-9a-f-]{36}$`));
const heading = async (page) => (await page.locator("h1").innerText()).trim();
const number = async (page) => (await heading(page)).match(/[A-Z]+-\d{4}-\d+/)[0];
const onHand = async (page, code) => {
  await page.goto(`${BASE}/materials?q=${code}`);
  const cells = await page.locator("tbody tr").first().locator("td").allInnerTexts();
  return Number(cells[4].replace(/,/g, ""));
};
async function confirm(page, key, reason) {
  const dialog = page.getByRole("alertdialog");
  if (reason) await dialog.locator("textarea").fill(reason);
  await button(dialog, key).click();
  await dialog.waitFor({ state: "detached" });
}
async function login(page, username, password) {
  await page.goto(`${BASE}/login`);
  await page.fill("[name=username]", username);
  await page.fill("[name=password]", password);
  await page.locator("form button[type=submit], form button:not([type])").last().click();
  await page.waitForURL(/dashboard/);
}
async function download(page, start) {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 40_000 }), start()]);
  const to = path.join(OUT, file.suggestedFilename());
  await file.saveAs(to);
  return { name: file.suggestedFilename(), bytes: await readFile(to), to };
}

const admin = await person();
const staff = await person();
let issue, invoice;

await step("first visit creates the administrator", admin, async (p) => {
  await p.goto(BASE);
  await p.waitForURL(/setup/);
  await p.fill("[name=name]", "Test Admin");
  await p.fill("[name=username]", "admin");
  await p.fill("[name=password]", "admin-pass-1");
  await p.locator("form button").last().click();
  await p.waitForURL(/settings/);
});
await step("sample data goes in", admin, async (p) => {
  await button(p, "sample.insert").click();
  await confirm(p, "sample.insert");
  await p.getByText(t("sample.banner")).waitFor();
});
await step("every menu and tab opens from the page before it", admin, async (p) => {
  await p.goto(`${BASE}/dashboard`);
  const go = async (link) => {
    const href = await link.getAttribute("href");
    await link.click();
    await p.waitForURL((u) => u.pathname === href || (href === "/sales" && u.pathname.startsWith("/sales")));
    await p.locator("h1").first().waitFor();
  };
  const menu = await p.locator("aside nav a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  expect(menu.length > 15, "the menu is too short");
  for (const href of menu) {
    await go(p.locator(`aside nav a[href="${href}"]`));
    const tabs = await p.locator("main nav a, main [role=tablist] a").evaluateAll((a) => a.map((x) => x.getAttribute("href")).filter((x) => !x.includes("?")));
    for (const tab of new Set(tabs)) await go(p.locator(`main a[href="${tab}"]`).first());
  }
});
await step("company information is saved", admin, async (p) => {
  await p.goto(`${BASE}/settings`);
  await field(p, "f.companyNameEn").fill("E2E Construction");
  await p.locator("form").first().getByRole("button", { name: t("save"), exact: true }).click();
  await p.locator("aside, header").getByText("E2E Construction").first().waitFor();
});
await step("administrator adds a staff account", admin, async (p) => {
  await p.goto(`${BASE}/users`);
  await button(p, "addUser").click();
  const d = p.getByRole("dialog");
  await field(d, "f.name").fill("Test Staff");
  await field(d, "f.username").fill("staff");
  await d.getByLabel(new RegExp(`^${t("f.password")}`)).fill("staff-pass-1");
  await button(d, "save").click();
  await d.waitFor({ state: "detached" });
});
await step("staff signs in and sees no costs or administrator pages", staff, async (p) => {
  await login(p, "staff", "staff-pass-1");
  await p.goto(`${BASE}/materials`);
  expect(!(await p.locator("thead").innerText()).includes(t("f.averageCost")), "staff sees the average cost");
  for (const url of ["/users", "/audit-logs", "/accounting/journals", "/settings/backup", "/reports/profitLoss"]) {
    await p.goto(BASE + url);
    await p.getByText(t("noAccess.title")).waitFor({ timeout: 5000 }).catch(() => expect(false, `${url} is open to staff`));
  }
});
await step("staff submits a stock-out, stock does not move", staff, async (p) => {
  const before = await onHand(p, "MAT-00001");
  await p.goto(`${BASE}/stock-out/new`);
  await pick(p, p, "f.projectId", "PRJ-00001");
  await field(p, "f.receiverName").fill("Dara");
  await pick(p, line(p, 1), "f.materialId", "MAT-00001");
  await field(line(p, 1), "f.quantity").fill("15");
  await button(p, "submitForApproval").click();
  await saved(p, "/stock-out");
  issue = { url: p.url(), no: await number(p), before };
  expect(!(await button(p, "approve").isVisible()), "staff can approve");
  expect((await onHand(p, "MAT-00001")) === before, "stock moved before approval");
});
await step("too much is refused with a clear message", staff, async (p) => {
  await p.goto(`${BASE}/stock-out/new`);
  await pick(p, p, "f.projectId", "PRJ-00001");
  await field(p, "f.receiverName").fill("Dara");
  await pick(p, line(p, 1), "f.materialId", "MAT-00001");
  await field(line(p, 1), "f.quantity").fill("999999");
  await button(p, "submitForApproval").click();
  await p.locator("form [role=alert]").first().waitFor();
});
await step("administrator approves it, stock goes down", admin, async (p) => {
  await p.goto(`${BASE}/approvals`);
  await p.getByRole("link", { name: issue.no }).first().click();
  await button(p, "approve").click();
  await confirm(p, "approve");
  await button(p, "approve").waitFor({ state: "detached" });
  expect((await onHand(p, "MAT-00001")) === issue.before - 15, "stock did not go down by 15");
});
await step("staff asks for a change, administrator accepts it", staff, async (p) => {
  await p.goto(`${BASE}/materials?q=MAT-00002`);
  await p.getByRole("link", { name: "MAT-00002" }).click();
  await p.locator("h1").filter({ hasText: "MAT-00002" }).waitFor();
  await p.getByRole("button", { name: new RegExp(`^${t("askEdit")}`) }).first().click();
  const d = p.getByRole("dialog");
  await field(d, "f.minStock").fill("222");
  await d.locator("textarea").last().fill("Wrong minimum");
  await button(d, "sendRequest").click();
  await d.waitFor({ state: "detached" });
  current = admin;
  await admin.goto(`${BASE}/approvals/edit-requests?status=PENDING`);
  await admin.locator("tbody a").first().click();
  await admin.getByText("Wrong minimum").first().waitFor();
  await button(admin, "approve").click();
  await confirm(admin, "approve");
  await button(admin, "approve").waitFor({ state: "detached" });
  await admin.goto(`${BASE}/materials?q=MAT-00002`);
  expect((await admin.locator("tbody tr").first().innerText()).includes("222"), "the change was not made");
});
await step("a customer buys on credit and pays part", admin, async (p) => {
  const before = await onHand(p, "MAT-00001");
  await p.goto(`${BASE}/sales/invoices/new`);
  await pick(p, p, "f.customerId", "CUS-00001");
  await pick(p, line(p, 1), "f.materialId", "MAT-00001");
  await field(line(p, 1), "f.quantity").fill("10");
  await field(line(p, 1), "f.unitPrice").fill("7");
  await button(p, "submitAndApprove").click();
  await confirm(p, "approve", "Counter sale");
  await saved(p, "/sales/invoices");
  invoice = { url: p.url(), no: await number(p) };
  expect((await p.locator("main").innerText()).includes("$70.00"), "the total is not $70");
  await p.locator("main a[href*='/receipts/new']").first().click();
  await p.waitForURL(/receipts\/new/);
  await field(p, "f.amount").fill("30");
  await pick(p, p, "f.cashAccountId", "Cash");
  await button(p, "submitAndApprove").click();
  await confirm(p, "approve", "Counter sale");
  await saved(p, "/sales/receipts");
  await p.goto(invoice.url);
  expect((await p.locator("main").innerText()).includes("$40.00"), "$40 is not left to pay");
  expect((await onHand(p, "MAT-00001")) === before - 10, "stock did not go down by 10");
});
await step("a machine comes back damaged", admin, async (p) => {
  await p.goto(`${BASE}/equipment?q=EQ-00001`);
  await p.getByRole("link", { name: "EQ-00001" }).click();
  await p.locator("main a[href*='/returns/new']").first().click();
  await p.waitForURL(/returns\/new/);
  await p.waitForLoadState("networkidle");
  if (!(await field(p, "f.returnedBy").inputValue())) await field(p, "f.returnedBy").fill("Dara");
  await field(line(p, 1), "f.conditionAfter").selectOption("DAMAGED");
  const text = field(line(p, 1), "f.damageDescription");
  if (await text.count()) await text.fill("Broken handle");
  await button(p, "submitAndApprove").click();
  await confirm(p, "approve", "Checked myself");
  await saved(p, "/returns");
  await p.goto(`${BASE}/equipment?q=EQ-00001`);
  expect((await p.locator("tbody tr").first().innerText()).includes(t("status.DAMAGED")), "the machine is not marked damaged");
});
await step("exports: PDF, picture and Excel", admin, async (p) => {
  await p.goto(`${BASE}/materials`);
  const excel = await download(p, async () => { await button(p, "export").click(); await p.getByRole("menuitem", { name: "Excel" }).click(); });
  expect(excel.name.endsWith(".xlsx") && excel.bytes.subarray(0, 2).toString() === "PK", "not an Excel file");
  const picture = await download(p, async () => { await button(p, "export").click(); await p.getByRole("menuitem", { name: t("picture") }).click(); });
  expect(/\.(png|zip)$/.test(picture.name), `picture is ${picture.name}`);
  await p.goto(`${BASE}/print/list/materials`);
  await p.locator(".sheet:not(.sheet-measure)").first().waitFor();
  const pdf = await p.pdf({ preferCSSPageSize: true });
  await writeFile(path.join(OUT, "materials.pdf"), pdf);
  expect(/\/MediaBox \[0 0 59[45][.\d]* 84[12]/.test(pdf.toString("latin1")), "the PDF is not A4 portrait");
});
await step("importing: a good file and a bad one", admin, async (p) => {
  await p.goto(`${BASE}/settings/import`);
  const template = await download(p, () => p.getByRole("link", { name: t("import.download") }).click());
  const { default: writeExcelFile } = await import("write-excel-file/node");
  const { readSheet } = await import("read-excel-file/node");
  const [head] = await readSheet(template.bytes);
  const at = (key) => head.findIndex((h) => String(h).replace(" *", "") === t(key));
  const row = head.map(() => "");
  row[at("f.nameKh")] = "ក្រដាសខាត់"; row[at("f.nameEn")] = "Sandpaper"; row[at("f.categoryId")] = "Other Materials"; row[at("f.unitId")] = "pcs";
  const bad = [...row]; bad[at("f.unitId")] = "nothing";
  const file = await writeExcelFile([{ sheet: "Data", data: [head, row, bad].map((r) => r.map((value) => ({ value: String(value ?? ""), type: String }))) }]).toBuffer();
  await p.locator("input[type=file]").setInputFiles({ name: "materials.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: file });
  await p.waitForURL(/import\/[0-9a-f-]{36}|job=/, { timeout: 5000 }).catch(() => {});
  await p.getByText("Sandpaper").first().waitFor();
  await p.screenshot({ path: path.join(OUT, "import.png"), fullPage: true });
  await p.getByRole("button", { name: new RegExp(`^${t("import.confirm", { count: "1" })}`) }).click();
  await p.waitForURL(/materials/);
  await p.goto(`${BASE}/materials?q=Sandpaper`);
  expect((await p.locator("tbody tr").count()) === 1, "one sandpaper expected");
});
await step("backup downloads and passes a restore test", admin, async (p) => {
  await p.goto(`${BASE}/settings/backup`);
  const file = await download(p, () => p.getByRole("link", { name: t("backup.download") }).click());
  expect(file.bytes.length > 5000, "the backup is empty");
  expect(!file.bytes.includes(Buffer.from("Sandpaper")), "the backup is readable");
  await p.locator("input[type=file]").setInputFiles(file.to);
  const d = p.getByRole("dialog");
  await button(d, "backup.test").click();
  await d.getByText(t("backup.type")).waitFor();
  await p.screenshot({ path: path.join(OUT, "backup.png") });
});
await step("closing up to last month", admin, async (p) => {
  await p.goto(`${BASE}/accounting/periods`);
  await p.locator("main button", { hasText: t("lock.month") }).click();
  await button(p, "lock.close").click();
  await p.locator("main svg.lucide-lock").first().waitFor();
});
await step("sample data comes out, people stay", admin, async (p) => {
  await p.goto(`${BASE}/settings`);
  await button(p, "sample.remove").click();
  await confirm(p, "sample.remove");
  await p.getByText(t("sample.banner")).waitFor({ state: "detached" });
  expect((await p.goto(`${BASE}/materials`)).ok(), "materials do not open");
  expect(!(await p.locator("main").innerText()).includes("MAT-00001"), "sample materials are still there");
  await staff.goto(`${BASE}/dashboard`);
  await staff.locator("h1").waitFor();
  expect(staff.url().endsWith("/dashboard"), "staff was signed out");
});

if (problems.length) console.log(`\nBrowser errors:\n${[...new Set(problems)].join("\n")}`);
console.log(failed || problems.length ? `\n${failed} steps failed` : "\nEverything works.");
await browser.close();
process.exit(failed || problems.length ? 1 : 0);
