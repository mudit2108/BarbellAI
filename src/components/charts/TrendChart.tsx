"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme as t } from "./chartTheme";

export interface TrendPoint {
  date: string;
  value: number;
}

interface TrendChartProps {
  data: TrendPoint[];
  valueLabel: string;
  /** Appended to values in the tooltip ("kg"). */
  unit?: string;
  height?: number;
}

const tick = { fontSize: 10, fill: t.axisText, fontFamily: t.fontFamily };

export function TrendChart({ data, valueLabel, unit, height = 200 }: TrendChartProps) {
  if (data.length === 0) {
    return <p className="py-10 text-center text-sm text-muted">No data yet.</p>;
  }
  const lastIndex = data.length - 1;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: -20 }}>
        <CartesianGrid vertical={false} stroke={t.grid} strokeWidth={1} />
        <XAxis
          dataKey="date"
          tick={tick}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
        />
        <YAxis tick={tick} tickLine={false} axisLine={false} domain={["auto", "auto"]} width={52} />
        <Tooltip
          cursor={{ stroke: t.cursor, strokeWidth: 1 }}
          formatter={(value) => [`${value}${unit ? ` ${unit}` : ""}`, valueLabel]}
          contentStyle={{
            background: t.surface,
            border: `1px solid ${t.cursor}`,
            borderRadius: 12,
            fontSize: 13,
            fontFamily: t.fontFamily,
            color: t.labelText,
          }}
          labelStyle={{ color: t.mutedText, marginBottom: 2 }}
          itemStyle={{ color: t.labelText, padding: 0 }}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={t.line}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          isAnimationActive={false}
          // Markers only when there are few points; the latest point is always emphasised.
          dot={(props: { cx?: number; cy?: number; index?: number }) => {
            const { cx, cy, index } = props;
            if (cx == null || cy == null) return <g key={`dot-${index}`} />;
            const isLast = index === lastIndex;
            if (!isLast && data.length > 12) return <g key={`dot-${index}`} />;
            return (
              <circle
                key={`dot-${index}`}
                cx={cx}
                cy={cy}
                r={isLast ? 5 : 4}
                fill={isLast ? t.line : t.surface}
                stroke={isLast ? t.surface : t.line}
                strokeWidth={2}
              />
            );
          }}
          activeDot={{ r: 5, fill: t.line, stroke: t.surface, strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
