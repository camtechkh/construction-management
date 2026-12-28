"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/components/shared/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import type { Pair, Point } from "@/modules/dashboard";

const BLUE = "#2f66c4";
const ORANGE = "#c26f12";
const short = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const axis = { tick: { fontSize: 12, fill: "var(--muted-foreground)" }, tickLine: false, axisLine: false } as const;
const box = { borderRadius: 8, border: "1px solid var(--border)", color: "var(--foreground)", fontSize: 14 };

type Common = { money: boolean };
const show = (v: unknown, money: boolean) => (money ? formatMoney(v as number) : formatNumber(v as number));

function Empty() {
  return <p className="grid h-56 place-items-center text-muted-foreground">{useT()("empty")}</p>;
}
/** Months across, one or two measures of the same kind. */
export function MonthChart({ data, money, name }: Common & { data: Point[] | Pair[]; name: string }) {
  const t = useT();
  const pair = "in" in data[0];
  if (!data.some((d) => ("in" in d ? d.in || d.out : d.value))) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data as Point[]} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={8} />
        <YAxis {...axis} width={48} tickFormatter={(v) => short.format(v)} />
        <Tooltip cursor={{ fill: "var(--accent)", opacity: 0.6 }} contentStyle={box} formatter={(v) => show(v, money)} />
        {pair && <Legend iconType="square" iconSize={10} formatter={(v) => <span className="text-foreground">{v}</span>} />}
        {pair ? (
          <>
            <Bar dataKey="in" name={t("nav.stockIn")} fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={18} />
            <Bar dataKey="out" name={t("nav.stockOut")} fill={ORANGE} radius={[4, 4, 0, 0]} maxBarSize={18} />
          </>
        ) : <Bar dataKey="value" name={name} fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={26} />}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Names down the side with the amount written at the end of each bar. */
export function RankChart({ data, money, name }: Common & { data: Point[]; name: string }) {
  if (!data.some((d) => d.value)) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(150, data.length * 34 + 12)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 64, left: 0, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" {...axis} width={132} tickFormatter={(v: string) => (v.length > 19 ? `${v.slice(0, 18)}…` : v)} interval={0} />
        <Tooltip cursor={{ fill: "var(--accent)", opacity: 0.6 }} contentStyle={box} formatter={(v) => show(v, money)} />
        <Bar dataKey="value" name={name} fill={BLUE} radius={[0, 4, 4, 0]} maxBarSize={18}>
          <LabelList dataKey="value" position="right" fill="var(--foreground)" fontSize={12} formatter={(v) => (money ? `$${short.format(Number(v))}` : formatNumber(Number(v)))} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
