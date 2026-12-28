// Fails when a text is missing in one language, or when the code asks for a key that does not exist.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (l) => JSON.parse(readFileSync(`src/i18n/${l}.json`, "utf8"));
const [km, en] = [read("km"), read("en")];
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "generated" || e.name === "ui" ? [] : e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

const wanted = new Map();
const want = (key, where) => wanted.has(key) || wanted.set(key, where);
const code = files("src").map((f) => [f, readFileSync(f, "utf8")]);
for (const [f, s] of code) {
  // t("key"), t(x ? "a" : "b") and listed keys such as "nav.stockIn", "@f.reason" or label: "f.type".
  for (const [, args] of s.matchAll(/\bt\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)) for (const [, k] of args.replace(/\[[^\]]*\]\.includes\([^)]*\)/g, "").replace(/(===|!==|includes\()\s*"[^"]*"/g, "").replace(/\{[^{}]*\}/g, "").matchAll(/(?<![\[.\w])"([\w.]+)"/g)) want(k, f);
  for (const [, k] of s.matchAll(/"@?((?:nav|tab|sign|hint|note|err|msg|report|doc|f)\.[A-Za-z_][\w.]*)"/g)) want(k, f);
  if (/modules\/.*documents\.ts$|shared\/fields\.ts$|masters\.ts$/.test(f)) for (const [, name, rest] of s.matchAll(/\{ name: "(\w+)"([^}]*)/g)) if (!/label: "/.test(rest)) want(`f.${name}`, f);
  for (const [, c] of s.matchAll(/new AppError\("(\w+)"/g)) want(`err.${c}`, f);
  for (const [, c] of s.matchAll(/\bfail\("(\w+)"/g)) want(`err.${c}`, f);
}
// Choices that are put together at run time.
const schema = readFileSync("prisma/schema.prisma", "utf8");
const values = (name) => schema.match(new RegExp(`enum ${name} \\{([^}]*)\\}`))[1].trim().split(/\s+/);
const each = (prefix, list) => list.forEach((v) => want(`${prefix}.${v}`, "schema"));
for (const e of ["RecordStatus", "DocStatus", "EquipmentStatus", "AssignmentStatus", "JournalStatus", "PaymentStatus", "AssetStatus", "PeriodStatus", "JobStatus"]) each("status", values(e));
for (const v of values("ProjectStatus")) want(`status.P_${v}`, "schema"), want(`projectStatus.${v}`, "schema");
for (const v of values("DocType")) want(`doc.${v}`, "schema"), v !== "DEPRECIATION" && want(`doc.${v}.list`, "schema");
for (const [p, e] of [["condition", "EquipmentCondition"], ["movement", "MovementType"], ["itemType", "ItemType"], ["currency", "Currency"], ["paymentMethod", "PaymentMethod"], ["maintenanceType", "MaintenanceType"], ["repairResult", "RepairResult"], ["accountType", "AccountType"], ["approvalAction", "ApprovalAction"], ["payStatus", "PaymentStatus"]]) each(p, values(e));
const source = (f) => readFileSync(f, "utf8");
for (const [, p] of source("src/lib/permissions.ts").split("as const")[0].matchAll(/"([\w.]+)"/g).map((m) => [0, m[1]])) want(`perm.${p}`, "permissions");
for (const [, k] of source("src/modules/masters.ts").matchAll(/key: "(\w+)"/g)) want(`master.${k}`, "masters");
for (const [, k] of source("src/modules/reports/index.ts").matchAll(/^ {2}(\w+): \{(?=\s*(?:\n\s*)?group:| group)/gm)) want(`report.${k}`, "reports");
for (const [, k] of source("src/modules/reports/index.ts").matchAll(/\["(\w+)", "(?:text|code|date|number|money)"\]/g)) want(`f.${k}`, "reports");
// List columns and filters: { key: "x" }, code("x"), money("x"), equals("x"...).
const listCode = source("src/modules/lists.ts");
for (const [, k, rest] of listCode.matchAll(/\{ key: "(\w+)"([^{}]*)/g)) if (!/label: "/.test(rest)) want(`f.${k}`, "lists");
for (const [, k] of listCode.matchAll(/\b(?:money|num|date|named|status|code|byId|equals)\("(\w+)"[^)]*/g)) want(`f.${k}`, "lists");
for (const [, p, v] of listCode.matchAll(/equals\("\w+", "(\w+)", \[([^\]]*)\]/g)) for (const [, x] of v.matchAll(/"(\w+)"/g)) want(`${p}.${x}`, "lists");
for (const [, p, v] of listCode.matchAll(/prefix: "(\w+)", values: \[([^\]]*)\]/g)) for (const [, x] of v.matchAll(/"(\w+)"/g)) want(`${p}.${x}`, "lists");
for (const x of source("src/services/notification.service.ts").match(/NOTIFICATION_TYPES = \[([^\]]*)/)[1].matchAll(/"(\w+)"/g)) want(`noteType.${x[1]}`, "notifications");
for (const [, v] of code.flatMap(([, s]) => [...s.matchAll(/entityType: "(\w+)"/g)])) if (!wanted.has(`master.${v}`) && !wanted.has(`doc.${v}`)) want(`entity.${v}`, "audit");

const problems = [];
for (const [k, f] of [...wanted].sort()) if (!(k in en) || !(k in km)) problems.push(`missing ${k}   (${f})`);
for (const k of Object.keys(km)) if (!(k in en)) problems.push(`only in km: ${k}`);
for (const k of Object.keys(en)) if (!(k in km)) problems.push(`only in en: ${k}`);
for (const k of Object.keys(en)) {
  const holes = (s) => [...(s ?? "").matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  if (k in km && holes(en[k]) !== holes(km[k])) problems.push(`different values in ${k}`);
}
// A key nobody mentions is a leftover, unless its group is put together at run time.
if (process.argv.includes("--unused")) {
  const all = code.map(([, s]) => s).join("\n");
  for (const k of Object.keys(en)) if (!wanted.has(k) && !all.includes(k) && !all.includes(`\`${k.split(".")[0]}.\${`)) console.log(`unused? ${k}`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${Object.keys(en).length} texts in both languages, ${wanted.size} asked for by the code.`);
