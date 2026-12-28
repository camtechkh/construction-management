// Fails when a Khmer text in the app has no English, or lib/en.ts has a leftover.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const KHMER = /[\u1780-\u17ff]/;
const SKIP = new Set(["lib/en.ts", "lib/sample.ts"]);
const FIXED = new Set(["ខ្មែរ", "ភាសា / Language"]); // the language switch reads the same in both
const parse = (file) => ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

const used = new Map();
const problems = [];
const visit = (file) => (node) => {
  if (ts.isStringLiteralLike(node) && KHMER.test(node.text) && !FIXED.has(node.text)) used.set(node.text, file);
  if ((ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) && KHMER.test(node.text))
    problems.push(`${file}: not translatable: ${node.text.trim()}`);
  ts.forEachChild(node, visit(file));
};
for (const dir of ["app", "components", "lib"]) {
  for (const name of readdirSync(dir, { recursive: true })) {
    const file = join(dir, name);
    if (/\.tsx?$/.test(file) && !SKIP.has(file)) visit(file)(parse(file));
  }
}

const english = new Set();
const collect = (node) => {
  if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.name)) english.add(node.name.text);
  ts.forEachChild(node, collect);
};
collect(parse("lib/en.ts"));

for (const [text, file] of used) if (!english.has(text)) problems.push(`${file}: no English for: ${text}`);
for (const text of english) if (!used.has(text)) problems.push(`lib/en.ts: no longer used: ${text}`);
console.log(problems.length ? problems.join("\n") : `ok: ${used.size} texts`);
process.exit(problems.length ? 1 : 0);
