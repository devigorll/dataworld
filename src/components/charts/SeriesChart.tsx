"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtNumber } from "@/lib/client/format";
import type { SeriesPoint } from "@/lib/shared/types";

export const SERIES_VARS = ["--series-1", "--series-2", "--series-3", "--series-4", "--series-5", "--series-6"];

export interface Pivot {
  rows: Record<string, string | number | null>[];
  entities: { id: string; name: string; slot: number }[];
}

/**
 * Long → wide: one row per period, one column per entity.
 * `order` (entity ids, e.g. ISO3) fixes the entity order so that a colour follows the
 * country everywhere (chips, stats, chart), whatever order the source returned.
 */
export function pivot(points: SeriesPoint[], order: string[] = []): Pivot {
  const entities: { id: string; name: string; slot: number }[] = [];
  const byPeriod = new Map<string, Record<string, string | number | null>>();
  for (const p of points) {
    if (!entities.some((e) => e.id === p.entity)) entities.push({ id: p.entity, name: p.entityName, slot: 0 });
    const row = byPeriod.get(p.period) ?? { period: p.period };
    row[p.entity] = p.value;
    byPeriod.set(p.period, row);
  }
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  entities.sort((a, b) => rank(a.id) - rank(b.id));
  let extra = order.length;
  for (const e of entities) e.slot = order.includes(e.id) ? order.indexOf(e.id) : extra++;
  const rows = [...byPeriod.values()].sort((a, b) => String(a.period).localeCompare(String(b.period)));
  // Drop leading periods where every entity is empty (e.g. WB series starting in 1960 with no data)
  const firstWithData = rows.findIndex((r) => entities.some((e) => r[e.id] !== null && r[e.id] !== undefined));
  const lastWithData = rows.length - 1 - [...rows].reverse().findIndex((r) => entities.some((e) => r[e.id] !== null && r[e.id] !== undefined));
  return { rows: firstWithData < 0 ? [] : rows.slice(firstWithData, lastWithData + 1), entities };
}

function TooltipBox({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: { dataKey: string; value: number; name: string; color: string }[];
  label?: string;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="border border-line-strong bg-panel px-3 py-2 text-[12px] shadow-[var(--shadow)]">
      <p className="mb-1 font-mono text-[10.5px] uppercase tracking-wider text-faint">{label}</p>
      {payload
        .filter((p) => p.value !== null && p.value !== undefined)
        .sort((a, b) => b.value - a.value)
        .map((p) => (
          <p key={p.dataKey} className="flex items-center gap-2 text-fg">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            <span className="flex-1 text-muted">{p.name}</span>
            <span className="tabular font-mono">{fmtNumber(p.value)}</span>
          </p>
        ))}
      {unit && <p className="mt-1 text-[10.5px] text-faint">{unit}</p>}
    </div>
  );
}

export function SeriesChart({ data, kind, unit, height = 260 }: { data: Pivot; kind: "line" | "bar"; unit?: string; height?: number }) {
  const colors = useMemo(() => SERIES_VARS.map((v) => `var(${v})`), []);
  const many = data.rows.length > 40;
  const common = {
    data: data.rows,
    margin: { top: 8, right: 12, bottom: 0, left: 0 },
  };
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="0" />
      <XAxis
        dataKey="period"
        tick={{ fill: "var(--fg-faint)", fontSize: 10.5, fontFamily: "var(--font-geist-mono)" }}
        tickLine={false}
        axisLine={{ stroke: "var(--line-strong)" }}
        minTickGap={24}
      />
      <YAxis
        tick={{ fill: "var(--fg-faint)", fontSize: 10.5, fontFamily: "var(--font-geist-mono)" }}
        tickLine={false}
        axisLine={false}
        width={56}
        tickFormatter={(v: number) => fmtNumber(v, { compact: true })}
      />
      <Tooltip content={<TooltipBox unit={unit} />} cursor={{ stroke: "var(--fg-faint)", strokeWidth: 1, fill: "var(--panel-2)" }} />
      {data.entities.length > 1 && (
        <Legend
          iconType="plainline"
          wrapperStyle={{ fontSize: 11.5, color: "var(--fg-muted)", paddingTop: 6 }}
          formatter={(v) => <span style={{ color: "var(--fg-muted)" }}>{v}</span>}
        />
      )}
    </>
  );
  return (
    <div
      style={{ height }}
      className="w-full"
      role="img"
      aria-label={`Gráfico de ${kind === "line" ? "linhas" : "barras"} com ${data.entities.map((e) => e.name).join(", ")}`}
    >
      <ResponsiveContainer>
        {kind === "line" ? (
          <LineChart {...common}>
            {axes}
            {data.entities.map((e) => (
              <Line
                key={e.id}
                type="monotone"
                dataKey={e.id}
                name={e.name}
                stroke={colors[e.slot % colors.length]}
                strokeWidth={2}
                dot={many ? false : { r: 2.5, strokeWidth: 0, fill: colors[e.slot % colors.length] }}
                activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--panel)" }}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart {...common} barCategoryGap={many ? 1 : "18%"} barGap={2}>
            {axes}
            {data.entities.map((e) => (
              <Bar key={e.id} dataKey={e.id} name={e.name} fill={colors[e.slot % colors.length]} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
