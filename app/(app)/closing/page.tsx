import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import { DateInput } from "@/components/date-input";
import Link from "@/components/link";
import { Badge, ExportLink, PageHeader, Table } from "@/components/ui";
import { closeBooks, reopenBooks } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { closingReport, neighbours, readPeriod, type By } from "@/lib/closing";
import { query } from "@/lib/db";
import { day, num, time } from "@/lib/format";
import { readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "បិទបញ្ជី" };

const TABS: [By, string][] = [["day", "ប្រចាំថ្ងៃ"], ["week", "ប្រចាំសប្ដាហ៍"], ["month", "ប្រចាំខែ"], ["range", "ចន្លោះថ្ងៃ"]];

export default async function Closing({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const admin = user.role === "admin";
  const { params } = await readSearch(searchParams, ["by", "date", "from", "to"]);
  const p = readPeriod(params);
  const [r, closings] = await Promise.all([
    closingReport(p.from, p.to),
    query("SELECT c.*, u.name FROM closings c JOIN users u ON u.id = c.closed_by ORDER BY c.to_date DESC, c.id DESC LIMIT 30"),
  ]);
  const lock = closings[0]?.to_date as string | undefined;
  const closed = !!lock && lock >= p.to;
  const near = neighbours(p);
  const label = p.from === p.to ? day(p.from) : `${day(p.from)} ដល់ ${day(p.to)}`;
  const address: Record<string, string> = p.by === "range" ? { by: p.by, from: p.from, to: p.to } : { by: p.by, date: p.anchor };
  const stats: [string, string][] = [
    ["សម្ភារៈមានចលនា", `${r.materials.filter((m) => m.received || m.issued || m.adjusted).length} មុខ`],
    ["តម្លៃទិញចូល", `$${num(r.cost, 2)}`],
    ["គ្រឿងម៉ូទ័របើកចេញ", num(r.tools.out)],
    ["គ្រឿងម៉ូទ័រប្រគល់វិញ", num(r.tools.returned)],
    ["នៅក្រៅឃ្លាំងចុងគ្រា", num(r.tools.still_out)],
  ];
  return (
    <>
      <PageHeader title="បិទបញ្ជី" sub="សង្ខេបស្តុកដើមគ្រា ចូល ចេញ និងចុងគ្រា។">
        <ExportLink kind="closing" params={address} />
      </PageHeader>

      <nav aria-label="រយៈពេល" className="mb-3 grid grid-cols-2 gap-1 rounded-lg border border-line bg-white p-1 sm:grid-cols-4">
        {TABS.map(([by, text]) => (
          <Link key={by} href={`/closing?by=${by}`} aria-current={by === p.by ? "page" : undefined} className={`rounded-md px-3 py-2 text-center font-medium ${by === p.by ? "bg-frame text-white" : "hover:bg-paper"}`}>
            {text}
          </Link>
        ))}
      </nav>

      <form key={`${p.by}${p.from}${p.to}`} className="mb-5 flex flex-wrap items-end gap-2">
        <input type="hidden" name="by" value={p.by} />
        {p.by === "range" ? (
          <>
            <label className="text-sm text-soft">ពីថ្ងៃ<DateInput name="from" defaultValue={p.from} required /></label>
            <label className="text-sm text-soft">ដល់ថ្ងៃ<DateInput name="to" defaultValue={p.to} required /></label>
          </>
        ) : (
          <>
            <Link className="btn" href={`/closing?by=${p.by}&date=${near.previous}`}>មុន</Link>
            <DateInput name="date" label="ជ្រើសរើសថ្ងៃ" defaultValue={p.anchor} required />
            {near.next && <Link className="btn" href={`/closing?by=${p.by}&date=${near.next}`}>បន្ទាប់</Link>}
          </>
        )}
        <button className="btn">បង្ហាញ</button>
      </form>

      <section className="mb-6 overflow-hidden rounded-lg border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-4 border-accent bg-frame px-4 py-3 text-white sm:px-5">
          <h2 className="text-xl leading-9">{label}</h2>
          <span className={`rounded px-3 py-0.5 font-medium ${closed ? "bg-white text-ok" : "bg-white/15"}`}>{closed ? "បានបិទ" : "មិនទាន់បិទ"}</span>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5">
          {stats.map(([k, v], i) => (
            <div key={k} className={`flex flex-col-reverse justify-end bg-white p-4 ${i === 0 ? "col-span-2 sm:col-span-1" : ""}`}>
              <dt className="text-sm text-soft">{k}</dt>
              <dd className="text-2xl leading-9 font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="space-y-6">
        <section>
          <h2 className="mb-2">ស្តុកសម្ភារៈ</h2>
          <Table empty={!r.materials.length && "មិនមានស្តុក ឬចលនាក្នុងរយៈពេលនេះទេ។"}>
            <thead>
              <tr><th>សម្ភារៈ</th><th className="n">ដើមគ្រា</th><th className="n">ចូល</th><th className="n">ចេញ</th><th className="n">កែតាមការរាប់</th><th className="n">ចុងគ្រា</th></tr>
            </thead>
            <tbody>
              {r.materials.map((m) => (
                <tr key={m.id}>
                  <td className="min-w-40"><Link className="link" href={`/materials/${m.id}`}>{m.name}</Link><span className="block text-sm text-soft">{m.code}</span></td>
                  <td className="n">{num(m.opening)}</td>
                  <td className="n text-ok">{m.received ? `+${num(m.received)}` : "–"}</td>
                  <td className="n text-info">{m.issued ? `-${num(m.issued)}` : "–"}</td>
                  <td className="n text-warn">{m.adjusted ? `${m.adjusted > 0 ? "+" : ""}${num(m.adjusted)}` : "–"}</td>
                  <td className="n font-semibold">{num(m.closing)} {m.unit}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>

        {r.projects.length > 0 && (
          <section>
            <h2 className="mb-2">បើកចេញតាមការដ្ឋាន</h2>
            <Table>
              <thead><tr><th>ការដ្ឋាន</th><th>សម្ភារៈ</th><th className="n">ចំនួន</th></tr></thead>
              <tbody>
                {r.projects.map((x, i) => (
                  <tr key={i}><td>{x.project}</td><td>{x.name}</td><td className="n font-medium">{num(x.qty)} {x.unit}</td></tr>
                ))}
              </tbody>
            </Table>
          </section>
        )}

        {admin && !closed && (
          <Fold title={`បិទបញ្ជី ${label}`}>
            <p>ក្រោយពេលបិទ គ្មានអ្នកណាអាចបញ្ចូល កែ ឬលុបស្តុកសម្ភារៈចាប់ពីថ្ងៃទី {day(p.to)} ថយក្រោយបានទេ រហូតដល់ Admin បើកបញ្ជីវិញ។</p>
            <ActionForm action={closeBooks.bind(null, p.from, p.to, new URLSearchParams(address).toString())} submit="បិទបញ្ជី">
              <div>
                <label className="label" htmlFor="closing-note">កំណត់ចំណាំ</label>
                <input id="closing-note" name="note" className="input" />
              </div>
            </ActionForm>
          </Fold>
        )}

        <section>
          <h2 className="mb-2">បញ្ជីដែលបានបិទ</h2>
          <Table empty={!closings.length && "មិនទាន់មានបញ្ជីដែលបានបិទទេ។"}>
            <thead><tr><th>រយៈពេល</th><th className="hidden sm:table-cell">បិទដោយ</th><th /></tr></thead>
            <tbody>
              {closings.map((c, i) => (
                <tr key={c.id}>
                  <td>
                    <Link className="link" href={`/closing?by=range&from=${c.from_date}&to=${c.to_date}`}>{day(c.from_date)} ដល់ {day(c.to_date)}</Link>
                    {c.note && <span className="block text-sm text-soft">{c.note}</span>}
                  </td>
                  <td className="hidden sm:table-cell">{c.name}<span className="block text-sm text-soft">{time(c.closed_at)}</span></td>
                  <td className="text-right">
                    {i === 0 && admin ? <ActionForm action={reopenBooks.bind(null, c.id)} submit="បើកវិញ" submitClass="btn" /> : <Badge tone="ok">បានបិទ</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      </div>
    </>
  );
}
