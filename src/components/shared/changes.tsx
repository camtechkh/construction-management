import type { T } from "@/lib/translate";
import { fieldLabel } from "@/modules/record-view";

const HIDDEN = ["id", "createdAt", "updatedAt", "createdById", "approvedById"];
/** What was there and what comes instead, one field a line. */
export function Changes({ type, before, after, t, words }: { type: string; before: Record<string, string>; after: Record<string, string>; t: T; words: [string, string] }) {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !HIDDEN.includes(k) && (before[k] || after[k]));
  const both = Object.keys(before).length > 0 && Object.keys(after).length > 0;
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="grid-table">
        <thead><tr><th>{t("f.field")}</th>{Object.keys(before).length > 0 && <th>{words[0]}</th>}{Object.keys(after).length > 0 && <th>{words[1]}</th>}</tr></thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k}>
              <td className="font-medium">{fieldLabel(type, k, t)}</td>
              {Object.keys(before).length > 0 && <td className="[overflow-wrap:anywhere] whitespace-pre-wrap">{before[k]}</td>}
              {Object.keys(after).length > 0 && <td className={`[overflow-wrap:anywhere] whitespace-pre-wrap ${both && before[k] !== after[k] ? "bg-[#fdf3df] font-medium" : ""}`}>{after[k]}</td>}
            </tr>
          ))}
          {!keys.length && <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">{t("noChanges")}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
