import type { Row } from "@/lib/db";
import { day, INVOICE_STATUS, invoiceStatus, today, usd } from "@/lib/format";
import { getT } from "@/lib/i18n";
import Link from "./link";
import { Badge, Table } from "./ui";

export async function InvoiceTable({ rows, hideCustomer }: { rows: Row[]; hideCustomer?: boolean }) {
  const t = await getT();
  const now = today();
  return (
    <Table empty={!rows.length && t("មិនទាន់មានវិក្កយបត្រទេ។")}>
      <thead>
        <tr>
          <th>{t("លេខវិក្កយបត្រ")}</th>
          {!hideCustomer && <th className="hidden sm:table-cell">{t("អតិថិជន")}</th>}
          <th className="n">{t("សរុប")}</th>
          <th className="n hidden md:table-cell">{t("បានបង់")}</th>
          <th className="n hidden md:table-cell">{t("នៅជំពាក់")}</th>
          <th className="hidden lg:table-cell">{t("ថ្ងៃត្រូវបង់ប្រាក់")}</th>
          <th className="hidden sm:table-cell">{t("ស្ថានភាព")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((i) => {
          const status = INVOICE_STATUS[invoiceStatus({ total: i.amount, paid: i.paid })];
          const badge = i.voided ? <Badge tone="muted">{t("បានលុប")}</Badge> : <Badge tone={status.tone}>{t(status.label)}</Badge>;
          const customer = i.customer ?? t("អតិថិជនទូទៅ");
          return (
            <tr key={i.id} className={i.voided ? "text-soft" : ""}>
              <td>
                {i.voided ? i.code : <Link className="link" href={`/invoices/${i.id}`}>{i.code}</Link>}
                <span className="block text-sm text-soft">{day(i.date)}</span>
                {!hideCustomer && <span className="block text-sm sm:hidden">{customer}</span>}
              </td>
              {!hideCustomer && <td className="hidden sm:table-cell">{customer}<span className="block text-sm text-soft">{i.phone}</span></td>}
              <td className="n font-medium">{i.voided ? "–" : usd(i.amount)}<span className="block sm:hidden">{badge}</span></td>
              <td className="n hidden md:table-cell">{i.voided ? "–" : usd(i.paid)}</td>
              <td className={`n hidden md:table-cell ${i.owed > 0 ? "font-medium text-bad" : ""}`}>{i.voided ? "–" : usd(i.owed)}</td>
              <td className={`hidden whitespace-nowrap lg:table-cell ${i.owed > 0 && i.due_date && i.due_date < now ? "text-bad" : ""}`}>{day(i.due_date)}</td>
              <td className="hidden sm:table-cell">{badge}</td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
