import type { Row } from "@/lib/db";
import { fieldsFor, type Entity, type Value, type Values } from "@/lib/fields";
import { day, num } from "@/lib/format";

const ALL = (["material", "tool", "loan", "project"] as Entity[])
  .flatMap((e) => fieldsFor(e, { returned_date: "x" }))
  .concat(fieldsFor("movement", { type: "in" }));

/** Old and new value of every changed field, side by side. */
export function ChangeList({ before = {}, changes = {}, projects }: { before?: Values; changes?: Values; projects: Row[] }) {
  const keys = Object.keys(changes);
  if (!keys.length) return null;
  const show = (key: string, v: Value) => {
    if (v == null) return "(ទទេ)";
    if (key === "project_id") return projects.find((p) => p.id === v)?.name ?? v;
    if (key.endsWith("date")) return day(String(v));
    return typeof v === "number" ? num(v, 4) : v;
  };
  return (
    <ul className="mt-2 space-y-1">
      {keys.map((k) => (
        <li key={k} className="break-words">
          <span className="text-soft">{k === "person" ? "អ្នកផ្គត់ផ្គង់ / អ្នកទទួល" : (ALL.find((f) => f.key === k)?.label ?? k)}៖</span>{" "}
          <del className="text-bad">{show(k, before[k])}</del>{" "}
          <span className="text-soft">ទៅជា</span>{" "}
          <ins className="font-medium text-ok no-underline">{show(k, changes[k])}</ins>
        </li>
      ))}
    </ul>
  );
}
