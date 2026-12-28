import { notFound } from "next/navigation";
import { PrintView } from "@/components/print/print-view";
import { orNotFound } from "@/components/shared/document-view";
import { flat } from "@/components/shared/pages";
import { cellText, numeric } from "@/components/tables/data-table";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { goOf, letterhead } from "@/lib/paper";
import { formatDate, formatNumber, isIsoDate, today } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import { isListKey, listFilters, runList } from "@/modules/lists";
import { lookup } from "@/modules/lookups";

const LIMIT = 2000;
/** More columns than this do not fit across A4, so the less important ones make room. */
const WIDE = 8;

export default async function Page({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage();
  const [t, { key }, query] = [await getT(), await params, await flat(searchParams)];
  if (!isListKey(key)) notFound();
  const [list, { filters }, head] = await Promise.all([orNotFound(runList(key, query, { t, user }, { all: LIMIT })), listFilters(key, { t, user }), letterhead(t)]);
  const all = list.columns.filter((c) => c.type !== "image");
  const columns = all.length > WIDE ? all.filter((c) => !c.minor) : all;
  const chosen = await Promise.all(filters.filter((f) => query[f.name]).map(async (f) => {
    const v = query[f.name]!;
    const name = f.lookup ? isUuid(v) && (await lookup(f.lookup, "", user, t, v).catch(() => []))[0]?.label : f.options?.find((o) => o.value === v)?.label;
    return name && `${f.label}: ${name}`;
  }));
  const dates = [isIsoDate(query.from) && `${t("f.from")} ${formatDate(query.from)}`, isIsoDate(query.to) && `${t("f.to")} ${formatDate(query.to)}`].filter(Boolean).join(" ");
  const sub = [dates, ...chosen, query.q && `${t("search")}: ${query.q}`].filter(Boolean).join(" · ") || t("rowCount", { count: formatNumber(list.rows.length) });
  const search = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1] && e[0] !== "go")).toString();
  return (
    <PrintView
      {...head} go={goOf(query.go)} file={`${key}-${today()}`} excel={`/api/export/list/${key}?${search}`} note={list.total > LIMIT ? t("paper.cut", { count: formatNumber(LIMIT) }) : undefined}
      paper={{ title: list.title, sub, sections: [{ columns: columns.map((c) => ({ label: c.label, right: numeric(c), minor: c.minor })), rows: list.rows.map((r) => columns.map((c) => cellText(c, r.cells[c.key], t))), foot: list.totals && columns.map((c, i) => (i === 0 ? t("total") : c.key in list.totals! ? cellText(c, list.totals![c.key], t) : "")) }] }}
    />
  );
}
