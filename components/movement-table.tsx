import { getT } from "@/lib/i18n";
import Link from "./link";
import type { User } from "@/lib/auth";
import type { Row } from "@/lib/db";
import { day, MOVEMENT_TYPE, num } from "@/lib/format";
import { Thumb } from "./photo";
import { Badge, Table } from "./ui";

export async function MovementTable({ rows, user, hideMaterial }: { rows: Row[]; user: User; hideMaterial?: boolean }) {
  const t = await getT();
  const action = (v: Row) =>
    v.voided ? (
      <Badge tone="muted">{t("បានលុប")}</Badge>
    ) : (
      // Stock counts are the admin's own entries, so only the admin can take one back.
      (v.type !== "adjust" || user.role === "admin") && <Link className="link" href={`/movements/${v.id}`}>{t("កែ")}</Link>
    );
  return (
    <Table empty={!rows.length && t("មិនទាន់មានការចេញចូលទេ។")}>
      <thead>
        <tr>
          <th>{t("កាលបរិច្ឆេទ")}</th>
          {!hideMaterial && <th>{t("សម្ភារៈ")}</th>}
          <th className="n">{t("ចំនួន")}</th>
          <th className="hidden md:table-cell">{t("អ្នកផ្គត់ផ្គង់ / អ្នកទទួល")}</th>
          <th className="hidden lg:table-cell">{t("លេខប័ណ្ណ")}</th>
          <th className="hidden lg:table-cell">{t("អ្នកបញ្ចូល")}</th>
          <th className="hidden sm:table-cell" />
        </tr>
      </thead>
      <tbody>
        {rows.map((v) => (
          <tr key={v.id} className={v.voided ? "text-soft" : ""}>
            <td className="whitespace-nowrap">
              {day(v.date)}
              <span className="block"><Badge tone={v.voided ? "muted" : MOVEMENT_TYPE[v.type].tone}>{t(v.invoice_id ? "លក់" : MOVEMENT_TYPE[v.type].label)}</Badge></span>
            </td>
            {!hideMaterial && (
              <td>
                <div className="flex gap-3">
                  <Thumb id={v.photo_id} kind="material" className="hidden size-11 sm:grid" />
                  <div><Link className="link" href={`/materials/${v.material_id}`}>{v.name}</Link><span className="block text-sm text-soft">{v.code}</span></div>
                </div>
              </td>
            )}
            <td className="n">
              <span className={v.voided ? "line-through" : "font-medium"}>{v.delta > 0 && "+"}{num(v.delta)} {v.unit}</span>
              {v.unit_price != null && <span className="block text-sm text-soft">${num(v.unit_price, 4)}</span>}
              <span className="block sm:hidden">{action(v)}</span>
            </td>
            <td className="hidden md:table-cell">{v.person}<span className="block text-sm text-soft">{v.project}</span>{v.note && <span className="block text-sm text-soft">{v.note}</span>}</td>
            <td className="hidden lg:table-cell">{v.invoice_id ? <Link className="link" href={`/invoices/${v.invoice_id}`}>{v.ref_no}</Link> : v.ref_no}</td>
            <td className="hidden lg:table-cell">{v.user_name}</td>
            <td className="hidden text-right sm:table-cell">{action(v)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
