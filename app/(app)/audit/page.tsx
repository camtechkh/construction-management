import type { Metadata } from "next";
import { ChangeList } from "@/components/change-list";
import { ExportLink, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { time } from "@/lib/format";
import { readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "កំណត់ហេតុសកម្មភាព" };

export default async function Audit({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const { page } = await readSearch(searchParams, []);
  const [rows, projects] = await Promise.all([
    query(
      `SELECT a.*, u.name, count(*) OVER () AS total FROM audit_log a JOIN users u ON u.id = a.user_id
       ORDER BY a.id DESC LIMIT ${PAGE_SIZE} OFFSET $1`,
      [(page - 1) * PAGE_SIZE],
    ),
    query("SELECT id, name FROM projects"),
  ]);
  return (
    <>
      <PageHeader title="កំណត់ហេតុសកម្មភាព" sub="រាល់ការបង្កើត ការកែ ការលុប និងការអនុម័ត។">
        <ExportLink kind="audit" />
      </PageHeader>
      <Table empty={!rows.length && "មិនទាន់មានសកម្មភាពទេ។"}>
        <thead><tr><th>ពេលវេលា</th><th>សកម្មភាព</th></tr></thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className="text-sm whitespace-nowrap">{time(a.at)}<span className="block text-soft">{a.name}</span></td>
              <td>
                <span className="font-medium">{a.action}៖</span> {a.label}
                <ChangeList before={a.detail.before} changes={a.detail.changes} projects={projects} />
                {a.detail.reason && <p className="text-sm text-soft">មូលហេតុ៖ {a.detail.reason}</p>}
                {a.detail.note && <p className="text-sm text-soft">{a.detail.note}</p>}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager path="/audit" params={{}} page={page} total={rows[0]?.total ?? 0} />
    </>
  );
}
