import { getT, pageTitle } from "@/lib/i18n";
import { CalendarCheck, ChevronLeft, ChevronRight, Search as SearchIcon } from "lucide-react";
import Form from "next/form";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import { DateInput } from "@/components/date-input";
import Link from "@/components/link";
import { Badge, ExportBar, PageHeader, Table } from "@/components/ui";
import { closeBooks, reopenBooks } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { financeReport } from "@/lib/finance";
import { closingReport, neighbours, readPeriod, type By } from "@/lib/closing";
import { query } from "@/lib/db";
import { day, num, time, usd } from "@/lib/format";
import { categories } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("របាយការណ៍ និងបិទបញ្ជី");

const TABS: [By, string][] = [["day", "ប្រចាំថ្ងៃ"], ["week", "ប្រចាំសប្ដាហ៍"], ["month", "ប្រចាំខែ"], ["range", "ចន្លោះថ្ងៃ"]];

export default async function Closing({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const user = await requireUser();
  const admin = user.role === "admin";
  const { params } = await readSearch(searchParams, ["by", "date", "from", "to", "q", "category"]);
  const p = readPeriod(params);
  const [r, f, closings, types] = await Promise.all([
    closingReport(p.from, p.to, params),
    financeReport(p.from, p.to),
    query("SELECT c.*, u.name FROM closings c JOIN users u ON u.id = c.closed_by ORDER BY c.to_date DESC, c.id DESC LIMIT 30"),
    categories("materials"),
  ]);
  const lock = closings.find((c) => !c.sample)?.to_date as string | undefined;
  const closed = !!lock && lock >= p.to;
  const near = neighbours(p);
  const label = p.from === p.to ? day(p.from) : t("{0} ដល់ {1}", day(p.from), day(p.to));
  const address: Record<string, string> = p.by === "range" ? { by: p.by, from: p.from, to: p.to } : { by: p.by, date: p.anchor };
  const narrowed: Record<string, string> = { ...(params.q && { q: params.q }), ...(params.category && { category: params.category }) };
  const latest = closings.find((c) => !c.sample)?.id;
  const stats: [string, string][] = [
    [t("ការលក់"), usd(f.sales.total)],
    [t("ប្រាក់ទទួលពីអតិថិជន"), usd(f.cash.received)],
    [t("ចំណាយ"), usd(f.cash.spent)],
    admin ? [t("ចំណេញសុទ្ធ"), usd(f.profit)] : [t("សាច់ប្រាក់ចូល ដកចេញ"), usd(f.balance)],
    [t("អតិថិជននៅជំពាក់ចុងគ្រា"), usd(f.owed)],
    [t("សម្ភារៈមានចលនា"), t("{0} មុខ", r.materials.filter((m) => m.received || m.issued || m.adjusted).length)],
    [t("តម្លៃទិញចូល"), `$${num(r.cost, 2)}`],
    [t("គ្រឿងម៉ូទ័របើកចេញ"), num(r.tools.out)],
    [t("គ្រឿងម៉ូទ័រប្រគល់វិញ"), num(r.tools.returned)],
    [t("នៅក្រៅឃ្លាំងចុងគ្រា"), num(r.tools.still_out)],
  ];
  return (
    <>
      <PageHeader icon={CalendarCheck} title={t("របាយការណ៍ និងបិទបញ្ជី")} sub={t("សង្ខេបការលក់ ចំណូល ចំណាយ និងស្តុក។")}>
        <ExportBar kind="closing" params={{ ...address, ...narrowed }} />
      </PageHeader>

      <nav aria-label={t("រយៈពេល")} className="mb-3 grid grid-cols-2 gap-1 rounded-lg border border-line bg-white p-1 sm:grid-cols-4">
        {TABS.map(([by, text]) => (
          <Link key={by} href={`/closing?by=${by}`} aria-current={by === p.by ? "page" : undefined} className={`rounded-md px-3 py-2 text-center font-medium ${by === p.by ? "bg-frame text-white" : "hover:bg-paper"}`}>
            {t(text)}
          </Link>
        ))}
      </nav>

      <Form action="/closing" key={JSON.stringify(params)} className="mb-5 flex flex-wrap items-end gap-2">
        <input type="hidden" name="by" value={p.by} />
        {p.by === "range" ? (
          <>
            <label className="text-sm text-soft">{t("ពីថ្ងៃ")}<DateInput name="from" defaultValue={p.from} required /></label>
            <label className="text-sm text-soft">{t("ដល់ថ្ងៃ")}<DateInput name="to" defaultValue={p.to} required /></label>
          </>
        ) : (
          <>
            <Link className="btn" href={`/closing?by=${p.by}&date=${near.previous}`}><ChevronLeft aria-hidden /> {t("មុន")}</Link>
            <DateInput name="date" label={t("ជ្រើសរើសថ្ងៃ")} defaultValue={p.anchor} required />
            {near.next && <Link className="btn" href={`/closing?by=${p.by}&date=${near.next}`}>{t("បន្ទាប់")} <ChevronRight aria-hidden /></Link>}
          </>
        )}
        <label className="text-sm text-soft">{t("ឈ្មោះ ឬលេខកូដ")}<input name="q" defaultValue={params.q} className="input text-ink" /></label>
        <label className="text-sm text-soft">
          {t("ប្រភេទ")}
          <select name="category" defaultValue={params.category ?? ""} className="input text-ink">
            <option value="">{t("ទាំងអស់")}</option>
            {types.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <button className="btn"><SearchIcon aria-hidden /> {t("បង្ហាញ")}</button>
      </Form>

      <section className="mb-6 overflow-hidden rounded-lg border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-4 border-accent bg-frame px-4 py-3 text-white sm:px-5">
          <h2 className="text-xl leading-9">{label}</h2>
          <span className={`rounded px-3 py-0.5 font-medium ${closed ? "bg-white text-ok" : "bg-white/15"}`}>{closed ? t("បានបិទ") : t("មិនទាន់បិទ")}</span>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5">
          {stats.map(([k, v], i) => (
            <div key={k} className={`flex flex-col-reverse justify-end bg-white p-4 ${i === stats.length - 1 && stats.length % 2 ? "col-span-2 sm:col-span-1" : ""}`}>
              <dt className="text-sm text-soft">{k}</dt>
              <dd className="text-2xl leading-9 font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="space-y-6">
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section>
            <h2 className="mb-2">{t("ការលក់ ចំណូល និងចំណាយ")}</h2>
            <Table>
              <tbody>
                {f.lines(admin).map((l) => (
                  <tr key={l.label} className={l.strong ? "font-semibold" : ""}><td>{t(l.label)}</td><td className={`n ${l.amount < 0 ? "text-bad" : ""}`}>{usd(l.amount)}</td></tr>
                ))}
              </tbody>
            </Table>
            {admin && f.sales.uncosted > 0 && <p className="mt-2 text-sm text-warn">{t("ទំនិញលក់ {0} ជួរ មិនមានតម្លៃទិញ ដូច្នេះចំណេញអាចច្រើនជាងការពិត។", f.sales.uncosted)}</p>}
          </section>
          <div className="space-y-6">
            <section>
              <h2 className="mb-2">{t("ចំណាយតាមប្រភេទ")}</h2>
              <Table empty={!f.expenses.length && t("គ្មានទិន្នន័យ")}>
                <tbody>{f.expenses.map((x) => <tr key={x.category}><td>{x.category}</td><td className="n">{usd(x.amount)}</td></tr>)}</tbody>
              </Table>
            </section>
            <section>
              <h2 className="mb-2">{t("លក់តាមអតិថិជន")}</h2>
              <Table empty={!f.customers.length && t("គ្មានទិន្នន័យ")}>
                <tbody>{f.customers.map((x) => <tr key={x.id ?? 0}><td>{x.name ?? t("អតិថិជនទូទៅ")}</td><td className="n">{usd(x.amount)}</td></tr>)}</tbody>
              </Table>
            </section>
          </div>
        </div>
        {f.goods.length > 0 && (
          <section>
            <h2 className="mb-2">{t("ទំនិញលក់បាន")}</h2>
            <Table>
              <thead><tr><th>{t("ទំនិញ")}</th><th className="n">{t("ចំនួន")}</th><th className="n">{t("សរុប")}</th></tr></thead>
              <tbody>
                {f.goods.map((x) => <tr key={x.id}><td><Link className="link" href={`/materials/${x.id}`}>{x.name}</Link></td><td className="n">{num(x.qty)} {x.unit}</td><td className="n font-medium">{usd(x.amount)}</td></tr>)}
              </tbody>
            </Table>
          </section>
        )}
        <section>
          <h2 className="mb-2">{t("ស្តុកសម្ភារៈ")}</h2>
          <Table empty={!r.materials.length && t("មិនមានស្តុក ឬចលនាក្នុងរយៈពេលនេះទេ។")}>
            <thead>
              <tr><th>{t("សម្ភារៈ")}</th><th className="n">{t("ដើមគ្រា")}</th><th className="n">{t("ចូល")}</th><th className="n">{t("ចេញ")}</th><th className="n">{t("កែតាមការរាប់")}</th><th className="n">{t("ចុងគ្រា")}</th></tr>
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
            <h2 className="mb-2">{t("បើកចេញតាមការដ្ឋាន")}</h2>
            <Table>
              <thead><tr><th>{t("ការដ្ឋាន")}</th><th>{t("សម្ភារៈ")}</th><th className="n">{t("ចំនួន")}</th></tr></thead>
              <tbody>
                {r.projects.map((x, i) => (
                  <tr key={i}><td>{x.project ?? t("មិនបញ្ជាក់ការដ្ឋាន")}</td><td>{x.name}</td><td className="n font-medium">{num(x.qty)} {x.unit}</td></tr>
                ))}
              </tbody>
            </Table>
          </section>
        )}

        {admin && !closed && (
          <Fold title={t("បិទបញ្ជី {0}", label)}>
            <p>{t("ក្រោយពេលបិទ គ្មានអ្នកណាអាចបញ្ចូល កែ ឬលុបស្តុក ការលក់ ចំណូល និងចំណាយចាប់ពីថ្ងៃទី {0} ថយក្រោយបានទេ រហូតដល់ Admin បើកបញ្ជីវិញ។", day(p.to))}</p>
            <ActionForm action={closeBooks.bind(null, p.from, p.to, new URLSearchParams(address).toString())} submit={t("បិទបញ្ជី")}>
              <div>
                <label className="label" htmlFor="closing-note">{t("កំណត់ចំណាំ")}</label>
                <input id="closing-note" name="note" className="input" />
              </div>
            </ActionForm>
          </Fold>
        )}

        <section>
          <h2 className="mb-2">{t("បញ្ជីដែលបានបិទ")}</h2>
          <Table empty={!closings.length && t("មិនទាន់មានបញ្ជីដែលបានបិទទេ។")}>
            <thead><tr><th>{t("រយៈពេល")}</th><th className="hidden sm:table-cell">{t("បិទដោយ")}</th><th /></tr></thead>
            <tbody>
              {closings.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link className="link" href={`/closing?by=range&from=${c.from_date}&to=${c.to_date}`}>{day(c.from_date)}{" "}{t("ដល់")}{" "}{day(c.to_date)}</Link>
                    {c.note && <span className="block text-sm text-soft">{c.note}</span>}
                  </td>
                  <td className="hidden sm:table-cell">{c.name}<span className="block text-sm text-soft">{time(c.closed_at)}</span></td>
                  <td className="text-right">
                    {c.sample ? <Badge tone="muted">{t("គំរូ")}</Badge> : c.id === latest && admin ? <ActionForm action={reopenBooks.bind(null, c.id)} submit={t("បើកវិញ")} submitClass="btn" /> : <Badge tone="ok">{t("បានបិទ")}</Badge>}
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
