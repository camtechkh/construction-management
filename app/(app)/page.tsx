import Link from "@/components/link";
import { Badge, PageHeader, Table } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { day, MOVEMENT_TYPE, num, today } from "@/lib/format";

export default async function Home() {
  const user = await requireUser();
  const now = today();
  const [[c], low, late, recent] = await Promise.all([
    query(
      `SELECT (SELECT count(*) FROM materials WHERE NOT archived) AS materials,
              (SELECT count(*) FROM materials WHERE NOT archived AND qty <= min_qty) AS low,
              (SELECT count(*) FROM tools WHERE NOT archived) AS tools,
              (SELECT count(*) FROM tools WHERE NOT archived AND status = 'out') AS out,
              (SELECT count(*) FROM tools WHERE NOT archived AND status = 'repair') AS repair,
              (SELECT count(*) FROM loans WHERE returned_date IS NULL AND NOT voided AND due_date < $1) AS late`,
      [now],
    ),
    query(
      "SELECT id, code, name, unit, qty, min_qty FROM materials WHERE NOT archived AND qty <= min_qty ORDER BY qty / NULLIF(min_qty, 0) NULLS FIRST, name LIMIT 8",
    ),
    query(
      `SELECT l.id, l.borrower, l.phone, l.due_date, t.code, t.name FROM loans l JOIN tools t ON t.id = l.tool_id
       WHERE l.returned_date IS NULL AND NOT l.voided AND l.due_date < $1 ORDER BY l.due_date LIMIT 8`,
      [now],
    ),
    query(
      `SELECT v.id, v.type, v.delta, v.date, m.id AS material_id, m.name, m.unit, p.name AS project FROM movements v
       JOIN materials m ON m.id = v.material_id LEFT JOIN projects p ON p.id = v.project_id
       WHERE NOT v.voided ORDER BY v.id DESC LIMIT 8`,
    ),
  ]);
  const stats: [string, number, string, string][] = [
    ["សម្ភារៈទាំងអស់", c.materials, "/materials", ""],
    ["សម្ភារៈជិតអស់", c.low, "/materials?low=1", c.low ? "text-bad" : ""],
    ["គ្រឿងម៉ូទ័រទាំងអស់", c.tools, "/tools", ""],
    ["កំពុងប្រើក្រៅឃ្លាំង", c.out, "/loans", ""],
    ["ហួសថ្ងៃប្រគល់", c.late, "/loans?show=late", c.late ? "text-bad" : ""],
    ["កំពុងជួសជុល", c.repair, "/tools?status=repair", ""],
  ];
  return (
    <>
      <PageHeader title={`សួស្ដី ${user.name}`} sub={`ថ្ងៃទី ${day(now)}`} />
      <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Link className="btn btn-main text-center whitespace-normal" href="/stock/in">ទទួលសម្ភារៈចូល</Link>
        <Link className="btn btn-main text-center whitespace-normal" href="/stock/out">បើកសម្ភារៈចេញ</Link>
        <Link className="btn btn-main text-center whitespace-normal" href="/checkout">បើកគ្រឿងម៉ូទ័រចេញ</Link>
        <Link className="btn btn-main text-center whitespace-normal" href="/loans">ទទួលគ្រឿងម៉ូទ័រវិញ</Link>
      </div>
      <div className="mb-6 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-line gap-px sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, n, href, tone]) => (
          <Link key={label} href={href} className="bg-white p-4 hover:bg-paper">
            <span className={`block text-3xl leading-10 font-semibold tabular-nums ${tone}`}>{num(n)}</span>
            <span className="text-sm text-soft">{label}</span>
          </Link>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="min-w-0">
          <h2 className="mb-2">សម្ភារៈជិតអស់</h2>
          <Table empty={!low.length && "គ្មានសម្ភារៈជិតអស់ទេ។"}>
            <thead><tr><th>សម្ភារៈ</th><th className="n">នៅសល់</th><th className="n">អប្បបរមា</th></tr></thead>
            <tbody>
              {low.map((m) => (
                <tr key={m.id}>
                  <td><Link className="link" href={`/materials/${m.id}`}>{m.name}</Link> <span className="text-sm text-soft">{m.code}</span></td>
                  <td className="n font-medium text-bad">{num(m.qty)} {m.unit}</td>
                  <td className="n">{num(m.min_qty)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
        <section className="min-w-0">
          <h2 className="mb-2">គ្រឿងម៉ូទ័រហួសថ្ងៃប្រគល់</h2>
          <Table empty={!late.length && "គ្មានគ្រឿងម៉ូទ័រហួសថ្ងៃប្រគល់ទេ។"}>
            <thead><tr><th>គ្រឿងម៉ូទ័រ</th><th>អ្នកយកប្រើ</th><th className="n">ត្រូវប្រគល់</th></tr></thead>
            <tbody>
              {late.map((l) => (
                <tr key={l.id}>
                  <td><Link className="link" href={`/loans/${l.id}`}>{l.code}</Link> {l.name}</td>
                  <td>{l.borrower} {l.phone && <a className="link whitespace-nowrap" href={`tel:${l.phone}`}>{l.phone}</a>}</td>
                  <td className="n text-bad">{day(l.due_date)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
        <section className="min-w-0 xl:col-span-2">
          <h2 className="mb-2">ចេញចូលចុងក្រោយ</h2>
          <Table empty={!recent.length && "មិនទាន់មានការចេញចូលទេ។ ចាប់ផ្ដើមដោយបន្ថែមសម្ភារៈ រួចកត់ត្រាការទទួលចូល។"}>
            <tbody>
              {recent.map((v) => (
                <tr key={v.id}>
                  <td className="whitespace-nowrap">
                    {day(v.date)} <span className="block sm:ml-3 sm:inline"><Badge tone={MOVEMENT_TYPE[v.type].tone}>{MOVEMENT_TYPE[v.type].label}</Badge></span>
                  </td>
                  <td><Link className="link" href={`/materials/${v.material_id}`}>{v.name}</Link></td>
                  <td className="hidden sm:table-cell">{v.project}</td>
                  <td className="n">{v.delta > 0 && "+"}{num(v.delta)} {v.unit}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      </div>
    </>
  );
}
