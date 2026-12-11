"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS } from "@/constants";
import { formatNumber } from "@/lib/format";

/*
 * Recharts building blocks with the LeadFlow chart style:
 * horizontal light grid only, 12px muted axis text, no axis lines,
 * rounded bar ends, white tooltip card, legends or direct labels always.
 */

const AXIS = { fontSize: 12, fill: "#64748B" };
const GRID = "#EEF2F6";

/** White tooltip card with border and shadow. */
export function TooltipCard({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null;
  const title = labelFormatter ? labelFormatter(label, payload) : (payload[0]?.payload?.fullLabel ?? label);
  return (
    <div className="min-w-[140px] rounded-lg border bg-white px-3 py-2 text-xs shadow-pop">
      {title && <p className="mb-1 font-medium text-foreground">{title}</p>}
      <ul className="space-y-0.5">
        {payload.map((item) => (
          <li key={item.dataKey ?? item.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full" style={{ background: item.color ?? item.payload?.fill }} />
              {item.name}
            </span>
            <span className="font-medium text-foreground tabular-nums">{formatNumber(item.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LegendRow({ payload }) {
  return (
    <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {payload?.map((entry) => (
        <li key={entry.value} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: entry.color }} />
          {entry.value}
        </li>
      ))}
    </ul>
  );
}

/**
 * Trend over time (area). `series`: [{ key, label, color? }].
 * A single series has no legend; several series get one.
 */
export function TrendAreaChart({ data, series, height = 260, xKey = "label" }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {series.map((s, i) => {
              const color = s.color ?? CHART_COLORS[i % CHART_COLORS.length];
              return (
                <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} minTickGap={16} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} width={40} />
          <Tooltip content={<TooltipCard />} cursor={{ stroke: "#CBD5E1", strokeDasharray: "3 3" }} />
          {series.length > 1 && <Legend content={<LegendRow />} />}
          {series.map((s, i) => {
            const color = s.color ?? CHART_COLORS[i % CHART_COLORS.length];
            return (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={color}
                strokeWidth={2}
                fill={`url(#fill-${s.key})`}
                activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
              />
            );
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Horizontal bars for rankings and the pipeline. Values are labelled directly
 * at the end of each bar. `colors` maps row keys to colours; otherwise one hue.
 */
export function HorizontalBarChart({ data, height, color = CHART_COLORS[0], colors, valueLabel = "Count", labelWidth = 130 }) {
  const computedHeight = height ?? Math.max(120, data.length * 38 + 16);
  return (
    <div style={{ height: computedHeight }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }} barCategoryGap={8}>
          <CartesianGrid horizontal={false} vertical={false} />
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ ...AXIS, fill: "#334155" }}
            axisLine={false}
            tickLine={false}
            width={labelWidth}
          />
          <Tooltip content={<TooltipCard />} cursor={{ fill: "#F1F5F9" }} />
          <Bar dataKey="value" name={valueLabel} radius={[0, 4, 4, 0]} maxBarSize={22} fill={color}>
            {data.map((row) => (
              <Cell key={row.key ?? row.label} fill={colors?.[row.key] ?? color} />
            ))}
            <LabelList
              dataKey="value"
              position="right"
              className="tabular-nums"
              style={{ fontSize: 12, fill: "#0F172A", fontWeight: 500 }}
              formatter={(v) => formatNumber(v)}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Grouped vertical bars (e.g. monthly activity). `series`: [{ key, label, color? }]. */
export function GroupedBarChart({ data, series, height = 260, xKey = "label", allowDecimals = false, domain }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={allowDecimals} domain={domain} width={allowDecimals ? 52 : 40} />
          <Tooltip content={<TooltipCard />} cursor={{ fill: "#F1F5F9" }} />
          <Legend content={<LegendRow />} />
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color ?? CHART_COLORS[i % CHART_COLORS.length]}
              radius={[4, 4, 0, 0]}
              maxBarSize={18}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Donut for distributions (≤ 6 categories; extra ones fold into "Other").
 * The legend beside it lists every label with its value and share.
 */
export function DonutChart({ data, colors, height = 220, centerLabel = "Total" }) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  const rows =
    sorted.length > 6
      ? [
          ...sorted.slice(0, 5),
          { key: "__other", label: "Other", value: sorted.slice(5).reduce((sum, r) => sum + r.value, 0) },
        ]
      : sorted;
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const colorOf = (row, i) =>
    row.key === "__other" ? "#64748B" : (colors?.[row.key] ?? CHART_COLORS[i % CHART_COLORS.length]);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div style={{ height, width: height }} className="relative shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<TooltipCard labelFormatter={() => null} />} />
            <Pie
              data={rows}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              stroke="#ffffff"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {rows.map((row, i) => (
                <Cell key={row.key ?? row.label} fill={colorOf(row, i)} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-foreground tabular-nums">{formatNumber(total)}</span>
          <span className="text-xs text-muted-foreground">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5">
        {rows.map((row, i) => (
          <li key={row.key ?? row.label} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colorOf(row, i) }} />
              <span className="truncate text-foreground">{row.label}</span>
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">{formatNumber(row.value)}</span>
              {total > 0 && <span className="ml-1.5">{Math.round((row.value / total) * 100)}%</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
