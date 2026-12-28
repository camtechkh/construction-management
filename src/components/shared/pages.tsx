import Link from "next/link";
import { Plus } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DocumentForm } from "@/components/forms/document-form";
import { AddMaster, MasterActions } from "@/components/forms/master-buttons";
import { DataTable } from "@/components/tables/data-table";
import { ExportMenu } from "@/components/tables/export-menu";
import { FilterBar } from "@/components/tables/filter-bar";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can, type Permission, type SessionUser } from "@/lib/permissions";
import { model, prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import type { T } from "@/lib/translate";
import { plain, today } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import { DOCS } from "@/modules/documents";
import { listFilters, listTitle, MASTER_OF, runList } from "@/modules/lists";
import { MASTERS } from "@/modules/masters";
import { latestRate, prefill } from "@/modules/prefill";
import type { ListParams } from "@/types/list";
import type { DocKey, MasterKey } from "@/types/defs";
import { DocumentView, orNotFound } from "./document-view";
import { PageHeader } from "./page-header";

type Search = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type Param = { params: Promise<{ id: string }> };
export const flat = async (s: Search["searchParams"]): Promise<ListParams> => Object.fromEntries(Object.entries(await s).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));

type ListOptions = { path: string; title?: string; actions?: (c: { user: SessionUser; t: T }) => ReactNode; before?: (c: { user: SessionUser; t: T }) => ReactNode; where?: object; permission?: Permission };

/** Title, buttons, filters, table and pages of one list. */
export async function ListSection({ listKey, options, params, user, t }: { listKey: string; options: ListOptions; params: ListParams; user: SessionUser; t: T }) {
  const [list, bar] = await Promise.all([orNotFound(runList(listKey, params, { t, user }, { where: options.where })), listFilters(listKey, { t, user })]);
  const master = MASTER_OF[listKey] as MasterKey | undefined;
  const def = master && MASTERS[master];
  const doc = Object.hasOwn(DOCS, listKey) ? DOCS[listKey as DocKey] : undefined;
  const direct = can(user, "master.edit");
  // Lists without a page of their own are changed right in the row.
  const inRow = def && !["material", "equipment", "supplier", "customer", "project"].includes(def.key) && (direct || can(user, "edit_request.create"));
  const full = inRow ? plain((await model(prisma, def.model).findMany({ where: { id: { in: list.rows.map((r) => r.id) } } })) as Record<string, unknown>[]) : [];
  return (
    <>
      <PageHeader title={t(options.title ?? listTitle(listKey))}>
        {options.actions?.({ user, t })}
        <ExportMenu print={`/print/list/${listKey}`} excel={`/api/export/list/${listKey}`} />
        {doc && can(user, doc.create) && listKey !== "EDIT_REQUEST" && <Button asChild className="h-10"><Link href={`${doc.route}/new`}><Plus /> {t(`doc.${listKey}`)}</Link></Button>}
        {def?.create && can(user, def.create) && <AddMaster master={def.key} />}
      </PageHeader>
      {options.before?.({ user, t })}
      <FilterBar {...bar} />
      <DataTable list={list} params={params} path={options.path} t={t} actions={inRow ? (r) => { const row = full.find((f) => f.id === r.id)!; return <MasterActions compact master={def.key} id={r.id} name={String(row.binCode ?? row.symbol ?? row.name ?? row.code ?? t.nameOf(row) ?? "")} initial={row} direct={direct} />; } : undefined} />
    </>
  );
}

export function listPage(listKey: string, options: ListOptions) {
  return async function Page({ searchParams }: Search) {
    const user = await requirePage(options.permission);
    return <ListSection listKey={listKey} options={options} params={await flat(searchParams)} user={user} t={await getT()} />;
  };
}
export const docList = (type: DocKey, options: Partial<ListOptions> = {}) => listPage(type, { path: DOCS[type].route, ...options });

/** A new document, empty or filled in from the one it follows (?purchaseOrderId=...). */
export function docNew(type: DocKey) {
  const def = DOCS[type];
  return async function Page({ searchParams }: Search) {
    const user = await requirePage(def.create);
    const [t, params, rate, settings] = await Promise.all([getT(), flat(searchParams), latestRate(), getSettings()]);
    const header: Record<string, unknown> = { docDate: today() };
    let items: Record<string, unknown>[] | undefined;
    for (const f of def.fields) {
      const v = params[f.name];
      if (!v || (f.type === "lookup" && !isUuid(v))) continue;
      header[f.name] = v;
      if (!f.prefill) continue;
      const p = await prefill(type, f.name, v);
      Object.assign(header, p.header);
      items = p.items;
    }
    // From a machine or material page: that one is already on the first line.
    if (def.items && (isUuid(params.equipmentId) || isUuid(params.materialId))) items = [{ itemType: params.equipmentId ? "EQUIPMENT" : "MATERIAL", equipmentId: params.equipmentId, materialId: params.materialId }];
    if (def.items && isUuid(params.assignmentId)) items = [{ assignmentId: params.assignmentId }];
    if (params.itemType === "EQUIPMENT") items ??= [{ itemType: "EQUIPMENT" }];
    if (def.fields.some((f) => f.name === "receivedBy")) header.receivedBy ??= user.name;
    return (
      <>
        <PageHeader title={t("addRecord", { name: `@doc.${type}` })} back={{ href: def.route, label: t(`doc.${type}.list`) }} />
        <DocumentForm type={type} header={header} items={items} rate={rate} canApprove={can(user, "approval.decide") && settings.allowAdminOverride} canAttach={can(user, "attachment.upload")} />
      </>
    );
  };
}

export function docEdit(type: DocKey) {
  const def = DOCS[type];
  return async function Page({ params }: Param) {
    const user = await requirePage(def.create);
    const { id } = await params;
    if (!isUuid(id)) notFound();
    const doc = await model(prisma, def.model).findUnique({ where: { id }, ...(def.items && { include: { items: true } }) });
    if (!doc) notFound();
    if (!["DRAFT", "REJECTED"].includes(doc.status) || (doc.createdById !== user.id && user.role !== "ADMIN")) redirect(`${def.route}/${id}`);
    const [t, rate, settings] = await Promise.all([getT(), latestRate(), getSettings()]);
    const values = plain(doc) as Record<string, unknown> & { items?: Record<string, unknown>[] };
    return (
      <>
        <PageHeader title={`${t(`doc.${type}`)} ${doc.docNo}`} back={{ href: `${def.route}/${id}`, label: t("back") }} />
        <DocumentForm type={type} id={id} header={values} items={values.items} rate={rate} canApprove={can(user, "approval.decide") && settings.allowAdminOverride} canAttach={can(user, "attachment.upload")} />
      </>
    );
  };
}

export function docDetail(type: DocKey) {
  return async function Page({ params }: Param) {
    const user = await requirePage(DOCS[type].view);
    return <DocumentView type={type} id={(await params).id} user={user} t={await getT()} />;
  };
}
