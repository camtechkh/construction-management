import type { Row } from "@/lib/db";
import { query } from "@/lib/db";
import { time } from "@/lib/format";
import { getT } from "@/lib/i18n";
import { ChangeList } from "./change-list";
import Link from "./link";
import { Badge, Table } from "./ui";

const PAGES: Record<string, string> = { material: "/materials", tool: "/tools", loan: "/loans", customer: "/customers", invoice: "/invoices", cash: "/cash" };

export async function ActivityTable({ rows }: { rows: Row[] }) {
  const [t, projects] = await Promise.all([getT(), query("SELECT id, name FROM projects")]);
  return (
    <Table empty={!rows.length && t("មិនទាន់មានសកម្មភាពទេ។")}>
      <thead><tr><th>{t("ពេលវេលា")}</th><th>{t("អ្នកប្រើ")}</th><th>{t("សកម្មភាព")}</th></tr></thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="text-sm sm:whitespace-nowrap">{time(a.at)}</td>
            <td>{a.name} <span className="block"><Badge tone={a.role === "admin" ? "info" : "warn"}>{a.role === "admin" ? "Admin" : "Staff"}</Badge></span></td>
            <td>
              <span className="font-medium">{t(a.action)}</span>{" "}
              {PAGES[a.entity] && a.entity_id ? <Link className="link" href={`${PAGES[a.entity]}/${a.entity_id}`}>{a.label}</Link> : a.label}
              <ChangeList before={a.detail.before} changes={a.detail.changes} projects={projects} />
              {a.detail.reason && <p className="text-sm text-soft">{t("មូលហេតុ៖")} {a.detail.reason}</p>}
              {a.detail.note && <p className="text-sm text-soft">{a.detail.note}</p>}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
