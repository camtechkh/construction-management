import {
  CircleDollarSign,
  ClipboardCheck,
  Clock,
  DatabaseZap,
  Drill,
  HandCoins,
  Package,
  PackageMinus,
  PackagePlus,
  Receipt,
  ShoppingCart,
  TriangleAlert,
  Truck,
  Undo2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ActivityTable } from "@/components/activity-table";
import Link from "@/components/link";
import { Badge, PageHeader, Table } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { day, MOVEMENT_TYPE, num, today, usd } from "@/lib/format";
import { getT } from "@/lib/i18n";
import { listActivity } from "@/lib/lists";

export default async function Home() {
  const t = await getT();
  const user = await requireUser();
  const now = today();
  const admin = user.role === "admin";
  const [[c], low, late, recent, activity] = await Promise.all([
    query(
      `SELECT (SELECT count(*) FROM materials WHERE NOT archived) AS materials,
              (SELECT count(*) FROM materials WHERE NOT archived AND qty <= min_qty) AS low,
              (SELECT count(*) FROM tools WHERE NOT archived) AS tools,
              (SELECT count(*) FROM tools WHERE NOT archived AND status = 'out') AS out,
              (SELECT count(*) FROM tools WHERE NOT archived AND status = 'repair') AS repair,
              (SELECT count(*) FROM loans WHERE returned_date IS NULL AND NOT voided AND due_date < $1) AS late,
              (SELECT sum(qty * cost_price) FROM materials WHERE NOT archived) AS value,
              (SELECT coalesce(sum(x.total), 0) FROM invoices i JOIN invoice_totals x ON x.id = i.id WHERE NOT i.voided AND i.date = $1) AS sold,
              (SELECT coalesce(sum(x.total - x.paid), 0) FROM invoices i JOIN invoice_totals x ON x.id = i.id WHERE NOT i.voided) AS owed,
              EXISTS (SELECT 1 FROM users WHERE sample) AS sample`,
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
      `SELECT v.id, v.type, v.invoice_id, v.delta, v.date, m.id AS material_id, m.name, m.unit, p.name AS project FROM movements v
       JOIN materials m ON m.id = v.material_id LEFT JOIN projects p ON p.id = v.project_id
       WHERE NOT v.voided ORDER BY v.date DESC, v.id DESC LIMIT 8`,
    ),
    admin ? listActivity({}, 8, 0) : [],
  ]);
  const stats: [LucideIcon, string, string, string, string][] = [
    [Receipt, t("លក់ថ្ងៃនេះ"), usd(c.sold), `/invoices?from=${now}`, "text-ok bg-ok/10"],
    [HandCoins, t("អតិថិជននៅជំពាក់"), usd(c.owed), "/invoices?status=owing", "text-bad bg-bad/10"],
    [Package, t("សម្ភារៈទាំងអស់"), num(c.materials), "/materials", "text-frame bg-frame/10"],
    [TriangleAlert, t("សម្ភារៈជិតអស់"), num(c.low), "/materials?low=1", "text-bad bg-bad/10"],
    [CircleDollarSign, t("តម្លៃស្តុក (តាមតម្លៃទិញ)"), `$${num(c.value ?? 0, 0)}`, "/materials", "text-ok bg-ok/10"],
    [Drill, t("គ្រឿងម៉ូទ័រទាំងអស់"), num(c.tools), "/tools", "text-frame bg-frame/10"],
    [Truck, t("កំពុងប្រើក្រៅឃ្លាំង"), num(c.out), "/loans", "text-info bg-info/10"],
    [Clock, t("ហួសថ្ងៃប្រគល់"), num(c.late), "/loans?show=late", "text-bad bg-bad/10"],
    [Wrench, t("កំពុងជួសជុល"), num(c.repair), "/tools?status=repair", "text-warn bg-warn/10"],
    [ClipboardCheck, t("សំណើរង់ចាំ"), num(user.pending), "/requests", "text-accent bg-accent/10"],
  ];
  const actions: [LucideIcon, string, string][] = [
    [ShoppingCart, t("លក់ទំនិញ"), "/invoices/new"],
    [PackagePlus, t("ទទួលសម្ភារៈចូល"), "/stock/in"],
    [PackageMinus, t("បើកសម្ភារៈចេញ"), "/stock/out"],
    [Truck, t("បើកគ្រឿងម៉ូទ័រចេញ"), "/checkout"],
    [Undo2, t("ទទួលគ្រឿងម៉ូទ័រវិញ"), "/loans"],
  ];
  return (
    <>
      <PageHeader title={t("សួស្ដី {0}", user.name)} sub={t("ថ្ងៃទី {0}", day(now))} />
      {admin && (c.sample || (!c.materials && !c.tools)) && (
        <p className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/40 bg-warn/8 px-4 py-3">
          {c.sample ? t("ប្រព័ន្ធកំពុងមានទិន្នន័យគំរូ។ សូមលុបវា មុនចាប់ផ្ដើមប្រើពិតប្រាកដ។") : t("ប្រព័ន្ធនៅទទេ។ អាចបញ្ចូលទិន្នន័យគំរូ ដើម្បីមើលឧទាហរណ៍។")}
          <Link className="btn" href="/settings#sample"><DatabaseZap aria-hidden /> {t("ទិន្នន័យគំរូ")}</Link>
        </p>
      )}
      <div className="mb-5 grid grid-cols-2 gap-2 xl:grid-cols-5">
        {actions.map(([Icon, label, href]) => (
          <Link key={href} className={`btn btn-main flex-col py-3 text-center whitespace-normal sm:flex-row ${href === "/invoices/new" ? "col-span-2 xl:col-span-1" : ""}`} href={href}><Icon aria-hidden /> {label}</Link>
        ))}
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {stats.map(([Icon, label, n, href, tone]) => (
          <Link key={label} href={href} className="flex items-center gap-3 rounded-lg border border-line bg-white p-3 hover:border-soft sm:p-4">
            <span className={`hidden size-12 shrink-0 place-items-center rounded-lg sm:grid ${tone}`}><Icon aria-hidden className="size-6" /></span>
            <span className="min-w-0">
              <span className="block text-2xl leading-9 font-semibold tabular-nums">{n}</span>
              <span className="block text-sm leading-6 text-soft">{label}</span>
            </span>
          </Link>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="min-w-0">
          <h2 className="mb-2">{t("សម្ភារៈជិតអស់")}</h2>
          <Table empty={!low.length && t("គ្មានសម្ភារៈជិតអស់ទេ។")}>
            <thead><tr><th>{t("សម្ភារៈ")}</th><th className="n">{t("នៅសល់")}</th><th className="n">{t("អប្បបរមា")}</th></tr></thead>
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
          <h2 className="mb-2">{t("គ្រឿងម៉ូទ័រហួសថ្ងៃប្រគល់")}</h2>
          <Table empty={!late.length && t("គ្មានគ្រឿងម៉ូទ័រហួសថ្ងៃប្រគល់ទេ។")}>
            <thead><tr><th>{t("គ្រឿងម៉ូទ័រ")}</th><th>{t("អ្នកយកប្រើ")}</th><th className="n">{t("ត្រូវប្រគល់")}</th></tr></thead>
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
          <h2 className="mb-2">{t("ចេញចូលចុងក្រោយ")}</h2>
          <Table empty={!recent.length && t("មិនទាន់មានការចេញចូលទេ។ ចាប់ផ្ដើមដោយបន្ថែមសម្ភារៈ រួចកត់ត្រាការទទួលចូល។")}>
            <tbody>
              {recent.map((v) => (
                <tr key={v.id}>
                  <td className="whitespace-nowrap">
                    {day(v.date)} <span className="block sm:ml-3 sm:inline"><Badge tone={MOVEMENT_TYPE[v.type].tone}>{t(v.invoice_id ? "លក់" : MOVEMENT_TYPE[v.type].label)}</Badge></span>
                  </td>
                  <td><Link className="link" href={`/materials/${v.material_id}`}>{v.name}</Link></td>
                  <td className="hidden sm:table-cell">{v.project}</td>
                  <td className="n">{v.delta > 0 && "+"}{num(v.delta)} {v.unit}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
        {admin && (
          <section className="min-w-0 xl:col-span-2">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2>{t("សកម្មភាពចុងក្រោយ")}</h2>
              <Link className="link" href="/audit">{t("មើលទាំងអស់")}</Link>
            </div>
            <ActivityTable rows={activity} />
          </section>
        )}
      </div>
    </>
  );
}
