import Link from "next/link";
import type { Row } from "@/lib/db";
import { CONDITION, day } from "@/lib/format";
import { Badge, Table } from "./ui";

const action = (l: Row) =>
  l.voided ? (
    <Badge tone="muted">បានលុប</Badge>
  ) : (
    <Link className="link whitespace-nowrap" href={`/loans/${l.id}`}>{l.returned_date ? "មើល / កែ" : "ប្រគល់វិញ"}</Link>
  );

export function LoanTable({ rows, hideTool, empty }: { rows: Row[]; hideTool?: boolean; empty: string }) {
  return (
    <Table empty={!rows.length && empty}>
      <thead>
        <tr>
          {!hideTool && <th>គ្រឿងម៉ូទ័រ</th>}
          <th>អ្នកយកប្រើ</th>
          <th className="hidden md:table-cell">ថ្ងៃបើកចេញ</th>
          <th>ប្រគល់វិញ</th>
          <th className="hidden sm:table-cell" />
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id} className={l.voided ? "text-soft" : ""}>
            {!hideTool && <td><Link className="link whitespace-nowrap" href={`/tools/${l.tool_id}`}>{l.code}</Link><span className="block">{l.name}</span></td>}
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
                  <span className="block"><Badge tone={l.return_condition === "good" ? "ok" : "bad"}>{CONDITION[l.return_condition]}</Badge></span>
                </>
              ) : l.voided ? "–" : (
                <>
                  {l.due_date ? <span className="whitespace-nowrap">{day(l.due_date)}</span> : "មិនកំណត់"}
                  <span className="block">{l.late ? <Badge tone="bad">ហួសថ្ងៃ</Badge> : <Badge tone="info">កំពុងប្រើ</Badge>}</span>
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
