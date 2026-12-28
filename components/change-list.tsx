import { getT } from "@/lib/i18n";
import { query, type Row } from "@/lib/db";
import { fieldsFor, type Entity, type Value, type Values } from "@/lib/fields";
import { day, METHOD, num } from "@/lib/format";

const ALL = [...fieldsFor("movement", { type: "in" }), ...(["tool", "loan", "project", "material", "customer", "invoice", "cash"] as Entity[]).flatMap((e) => fieldsFor(e, { returned_date: "x" }))];

/** Old and new value of every changed field, side by side. */
export async function ChangeList({ before = {}, changes = {}, projects }: { before?: Values; changes?: Values; projects: Row[] }) {
  const t = await getT();
  const keys = Object.keys(changes);
  if (!keys.length) return null;
  const buyers = "customer_id" in changes ? await query("SELECT id, name FROM customers WHERE id = ANY($1)", [[before.customer_id, changes.customer_id]]) : [];
  const show = (key: string, v: Value) => {
    if (v == null) return t("(ទទេ)");
    if (key === "project_id") return projects.find((p) => p.id === v)?.name ?? v;
    if (key === "customer_id") return buyers.find((c) => c.id === v)?.name ?? v;
    if (key === "method") return t(METHOD[v] ?? String(v));
    if (key === "photo_id") {
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={`/photo/${v}?s=t`} alt={t("រូបភាព")} className="inline-block size-16 rounded-md border border-line object-cover align-middle" />;
    }
    if (key.endsWith("date")) return day(String(v));
    return typeof v === "number" ? num(v, 4) : v;
  };
  return (
    <ul className="mt-2 space-y-1">
      {keys.map((k) => (
        <li key={k} className="break-words">
          <span className="text-soft">{k === "person" ? t("អ្នកផ្គត់ផ្គង់ / អ្នកទទួល") : t(ALL.find((f) => f.key === k)?.label ?? k)}:</span>{" "}
          <del className="text-bad">{show(k, before[k])}</del>{" "}
          <span className="text-soft">{t("ទៅជា")}</span>{" "}
          <ins className="font-medium text-ok no-underline">{show(k, changes[k])}</ins>
        </li>
      ))}
    </ul>
  );
}
