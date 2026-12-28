import { getT, pageTitle } from "@/lib/i18n";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { PackageMinus, PackagePlus, ShoppingCart, Pencil } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import { MovementTable } from "@/components/movement-table";
import { Picture } from "@/components/photo";
import { Badge, Details, PageHeader } from "@/components/ui";
import { countStock } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { num } from "@/lib/format";
import { listMovements } from "@/lib/lists";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("សម្ភារៈ");

export default async function Material({ params }: IdParams) {
  const t = await getT();
  const user = await requireUser();
  const id = await readId(params);
  const [[m], movements] = await Promise.all([
    query("SELECT * FROM materials WHERE id = $1", [id]),
    listMovements({ material: id }, 50, 0),
  ]);
  if (!m) notFound();
  const price = (n: number | null) => (n == null ? null : `$${num(n, 4)}`);
  return (
    <>
      <PageHeader title={m.name} sub={m.code}>
        {!m.archived && (
          <>
            <Link className="btn btn-main" href={`/stock/in?m=${id}`}><PackagePlus aria-hidden /> {t("ទទួលចូល")}</Link>
            <Link className="btn btn-main" href={`/invoices/new?m=${id}`}><ShoppingCart aria-hidden /> {t("លក់ទំនិញ")}</Link>
            <Link className="btn btn-main" href={`/stock/out?m=${id}`}><PackageMinus aria-hidden /> {t("បើកចេញ")}</Link>
            <Link className="btn" href={`/materials/${id}/edit`}><Pencil aria-hidden /> {t("កែ")}</Link>
          </>
        )}
      </PageHeader>
      <div className="space-y-6">
        <div className="card flex flex-col gap-5 md:flex-row">
          <Picture id={m.photo_id} name={m.name} />
          <div className="min-w-0 flex-1">
          <p className="mb-4 flex flex-wrap items-center gap-x-3">
            <span className="text-3xl leading-10 font-semibold tabular-nums">{num(m.qty)} {m.unit}</span>
            {m.archived ? <Badge tone="muted">{t("បានលុប")}</Badge> : m.qty <= m.min_qty && <Badge tone="bad">{m.qty === 0 ? t("អស់") : t("ជិតអស់")}</Badge>}
          </p>
          <Details items={[
              [t("តម្លៃលក់"), price(m.sale_price)],
              [t("តម្លៃទិញ"), price(m.cost_price)],
              [t("ប្រភេទ"), m.category],
              [t("ម៉ាក"), m.brand],
              [t("ទំហំ / លក្ខណៈបច្ចេកទេស"), m.spec],
              [t("បាកូដ (Barcode)"), m.barcode],
              [t("អ្នកផ្គត់ផ្គង់"), m.supplier],
              [t("ប្រទេសផលិត"), m.origin],
              [t("ទីតាំងក្នុងឃ្លាំង"), m.location],
              [t("ចំនួនអប្បបរមា"), `${num(m.min_qty)} ${m.unit}`],
              [t("តម្លៃស្តុក (តាមតម្លៃទិញ)"), m.cost_price == null ? null : `$${num(m.cost_price * m.qty, 2)}`],
              [t("ការពិពណ៌នា"), m.note],
            ]} />
          </div>
        </div>
        {user.role === "admin" && !m.archived && (
          <Fold title={t("រាប់ស្តុកជាក់ស្ដែង")}>
            <p>{t("បញ្ចូលចំនួនដែលរាប់បានពិតប្រាកដ។ ប្រព័ន្ធនឹងកត់ត្រាភាពខុសគ្នាដោយស្វ័យប្រវត្តិ។")}</p>
            <ActionForm action={countStock.bind(null, id)} submit={t("រក្សាទុកការរាប់")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="counted">{t("ចំនួនដែលរាប់បាន")} ({m.unit})</label>
                  <input id="counted" name="counted" type="number" inputMode="decimal" step="any" min={0} required className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="count-note">{t("កំណត់ចំណាំ")}</label>
                  <input id="count-note" name="note" className="input" />
                </div>
              </div>
            </ActionForm>
          </Fold>
        )}
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2>{t("ប្រវត្តិចេញចូល")}</h2>
            {movements.length === 50 && <Link className="link" href={`/movements?q=${encodeURIComponent(m.code)}`}>{t("មើលទាំងអស់")}</Link>}
          </div>
          <MovementTable rows={movements} user={user} hideMaterial />
        </section>
      </div>
    </>
  );
}
