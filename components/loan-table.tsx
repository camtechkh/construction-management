import type { Row } from "@/lib/db";
import { CONDITION, day } from "@/lib/format";
import { getT } from "@/lib/i18n";
import Link from "./link";
import { Thumb } from "./photo";
import { Badge, Table } from "./ui";

export async function LoanTable({ rows, hideTool, empty }: { rows: Row[]; hideTool?: boolean; empty: string }) {
  const t = await getT();
  const action = (l: Row) =>
    l.voided ? (
      <Badge tone="muted">{t("បានលុប")}</Badge>
    ) : (
      <Link className="link whitespace-nowrap" href={`/loans/${l.id}`}>{l.returned_date ? t("មើល / កែ") : t("ប្រគល់វិញ")}</Link>
    );
  return (
    <Table empty={!rows.length && empty}>
      <thead>
        <tr>
          {!hideTool && <th>{t("គ្រឿងម៉ូទ័រ")}</th>}
          <th>{t("អ្នកយកប្រើ")}</th>
          <th className="hidden md:table-cell">{t("ថ្ងៃបើកចេញ")}</th>
          <th>{t("ប្រគល់វិញ")}</th>
          <th className="hidden sm:table-cell" />
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id} className={l.voided ? "text-soft" : ""}>
            {!hideTool && (
              <td>
                <div className="flex gap-3">
                  <Thumb id={l.photo_id} kind="tool" className="hidden size-11 sm:grid" />
                  <div><Link className="link whitespace-nowrap" href={`/tools/${l.tool_id}`}>{l.code}</Link><span className="block">{l.name}</span></div>
                </div>
              </td>
            )}
            <td>
              {l.borrower}
              {l.phone && <a className="link block text-sm whitespace-nowrap" href={`tel:${l.phone}`}>{l.phone}</a>}
              <span className="block text-sm text-soft">{l.project}</span>
            </td>
            <td className="hidden whitespace-nowrap md:table-cell">{day(l.out_date)}</td>
            <td>
              {l.returned_date ? (
                <>
                  <span className="whitespace-nowrap">{day(l.returned_date)}</span>
                  <span className="block"><Badge tone={l.return_condition === "good" ? "ok" : "bad"}>{t(CONDITION[l.return_condition])}</Badge></span>
                </>
              ) : l.voided ? "–" : (
                <>
                  {l.due_date ? <span className="whitespace-nowrap">{day(l.due_date)}</span> : t("មិនកំណត់")}
                  <span className="block">{l.late ? <Badge tone="bad">{t("ហួសថ្ងៃ")}</Badge> : <Badge tone="info">{t("កំពុងប្រើ")}</Badge>}</span>
                </>
              )}
              <span className="mt-1 block sm:hidden">{action(l)}</span>
            </td>
            <td className="hidden text-right sm:table-cell">{action(l)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
