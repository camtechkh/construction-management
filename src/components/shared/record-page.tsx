import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MasterActions } from "@/components/forms/master-buttons";
import { DataTable } from "@/components/tables/data-table";
import { AppError } from "@/lib/errors";
import { can, type SessionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { T } from "@/lib/translate";
import { plain } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import { runList } from "@/modules/lists";
import { MASTERS } from "@/modules/masters";
import { describe } from "@/modules/record-view";
import type { MasterKey } from "@/types/defs";
import { Attachments } from "./attachments";
import { Details, PageHeader, Panel } from "./page-header";

export type Ctx = { user: SessionUser; t: T };
export async function idOf(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return id;
}

type Props = Ctx & { master: MasterKey; record: { id: string }; title: ReactNode; name: string; listLabel: string; extra?: [string, ReactNode][]; actions?: ReactNode; children?: ReactNode; canDelete?: boolean };

/** One basic record: its fields, photos, buttons and whatever belongs to it. */
export async function RecordPage({ master, record, title, name, listLabel, user, t, extra = [], actions, children, canDelete = true }: Props) {
  const def = MASTERS[master];
  const [values, files] = await Promise.all([
    describe(master, Object.fromEntries(def.fields.map((f) => [f.name, plain((record as Record<string, unknown>)[f.name])])), user, t),
    prisma.attachment.findMany({ where: { entityType: master, entityId: record.id }, orderBy: { createdAt: "asc" }, select: { id: true, fileName: true, mimeType: true } }),
  ]);
  const cover = files.find((f) => f.mimeType.startsWith("image/"));
  const direct = can(user, "master.edit");
  const hidden = ["code", "status", ...(can(user, "cost.view") ? [] : ["contractValue"])];
  return (
    <>
      <PageHeader title={title} back={{ href: def.route!, label: t(listLabel) }}>
        {actions}
        {(direct || can(user, "edit_request.create")) && <MasterActions master={master} id={record.id} name={name} initial={plain(record)} direct={direct} canDelete={canDelete} back={def.route} />}
      </PageHeader>
      <div className="space-y-4">
        <Panel>
          <div className="flex flex-col gap-5 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover && <img src={`/api/files/${cover.id}`} alt={name} className="h-44 w-full shrink-0 rounded-md border object-contain sm:w-44" />}
            <div className="min-w-0 flex-1"><Details rows={[...extra, ...def.fields.filter((f) => !hidden.includes(f.name)).map((f): [string, ReactNode] => [t(f.label ?? `f.${f.name}`), values[f.name]])]} /></div>
          </div>
        </Panel>
        {children}
        <Panel title={t("attachments")}><Attachments files={files} entityType={master} entityId={record.id} canAdd={can(user, "attachment.upload")} canDelete={direct} /></Panel>
      </div>
    </>
  );
}

/** The newest rows of another list that belong to this record. Left out when the user may not see that list. */
export async function Related({ list, title, params = {}, where, more, action, user, t }: Ctx & { list: string; title: string; params?: Record<string, string>; where?: object; more?: string; action?: ReactNode }) {
  const r = await runList(list, params, { user, t }, { where, pageSize: 10 }).catch((e) => {
    if (e instanceof AppError && e.code === "FORBIDDEN") return null;
    throw e;
  });
  if (!r) return null;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t(title)} {r.total > 0 && <span className="font-normal text-muted-foreground">({r.total})</span>}</h2>
        <span className="flex items-center gap-3">{more && r.total > r.rows.length && <Link href={more} className="link">{t("seeAll")}</Link>}{action}</span>
      </div>
      <DataTable simple list={r} params={{}} path="" t={t} />
    </section>
  );
}
export function Tiles({ items }: { items: [string, ReactNode, boolean?][] }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map(([k, v, alert]) => <div key={k} className={`rounded-lg border bg-card px-4 py-3 ${alert ? "border-l-4 border-l-[#d9962a]" : ""}`}><p className="text-muted-foreground">{k}</p><p className="text-lg font-semibold sm:text-xl">{v}</p></div>)}</div>;
}
