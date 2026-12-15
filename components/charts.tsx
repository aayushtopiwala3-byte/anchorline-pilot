"use client";
import { useEffect, useState } from "react";
import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid, ReferenceLine, Legend } from "recharts";

const PALETTE = ["#c6f432", "#5b3df5", "#0f6b4a", "#8a7bff", "#9bd11f", "#2f2a6b", "#d9f77a", "#3a1fe0", "#6bbf8a", "#b3a8ff"];

function useMounted() { const [m, setM] = useState(false); useEffect(() => setM(true), []); return m; }

const tip = { contentStyle: { borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)", color: "var(--text)", fontSize: 12 }, itemStyle: { color: "var(--text)" } };

export function Donut({ data, center, centerSub }: { data: { name: string; value: number }[]; center: string; centerSub: string }) {
  const mounted = useMounted();
  return (
    <div className="relative h-[210px] w-full">
      {mounted && (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="94%" paddingAngle={2} cornerRadius={8} stroke="none" isAnimationActive={false}>
              {data.map((d, i) => <Cell key={d.name} fill={d.name === "Cash" ? "var(--card-2)" : PALETTE[i % PALETTE.length]} stroke={d.name === "Cash" ? "var(--border)" : "none"} />)}
            </Pie>
            <Tooltip {...tip} formatter={(v) => `$${Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`} />
          </PieChart>
        </ResponsiveContainer>
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <div className="display tnum text-[22px] font-semibold">{center}</div>
        <div className="text-[11.5px] text-muted">{centerSub}</div>
      </div>
    </div>
  );
}

export function WeekBars({ data }: { data: { label: string; pnl: number; practice: boolean; inProgress: boolean }[] }) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[200px]" />;
  return (
    <div className="h-[200px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 6, left: -12, bottom: 0 }}>
          <defs>
            <pattern id="hatch" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="#b6e21f" /><line x1="0" y1="0" x2="0" y2="8" stroke="#6f8f00" strokeWidth="4" />
            </pattern>
          </defs>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "currentColor" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(v) => `$${Math.round(v)}`} />
          <ReferenceLine y={0} stroke="rgba(0,0,0,0.25)" />
          <Tooltip {...tip} cursor={{ fill: "rgba(0,0,0,0.05)" }} formatter={(v) => [`$${Number(v).toFixed(0)}`, "P&L"]} />
          <Bar dataKey="pnl" radius={[10, 10, 10, 10]} maxBarSize={56} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.label} fill={d.practice ? "url(#hatch)" : d.inProgress ? "#3d5200" : "#1c2600"} fillOpacity={d.inProgress ? 0.55 : 1} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function EquityLine({ data, height = 260 }: { data: { t: string; book: number; spy: number | null }[]; height?: number }) {
  const mounted = useMounted();
  if (!mounted) return <div style={{ height }} />;
  return (
    <div style={{ height }} className="w-full text-muted">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="t" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "currentColor" }} minTickGap={40} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(v) => `${v > 0 ? "+" : ""}${Number(v).toFixed(1)}%`} domain={["auto", "auto"]} />
          <Tooltip {...tip} formatter={(v) => (v === null ? "—" : `${Number(v).toFixed(2)}%`)} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine y={0} stroke="var(--border)" />
          <Line type="monotone" dataKey="book" name="Anchorline" stroke="#5b3df5" strokeWidth={2.2} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="spy" name="S&P 500 (SPY)" stroke="#9bd11f" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Spark({ values, color = "#5b3df5" }: { values: number[]; color?: string }) {
  if (values.length < 2) return <span className="text-[11px] text-faint">—</span>;
  const w = 80, h = 22, min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / r) * (h - 2) - 1}`).join(" ");
  return <svg width={w} height={h} aria-hidden><polyline points={pts} fill="none" stroke={color} strokeWidth={1.6} /></svg>;
}

export function CostBars({ data }: { data: { day: string; pipeline: number; ask: number }[] }) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[220px]" />;
  return (
    <div className="h-[220px] w-full text-muted">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "currentColor" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(v) => `$${Number(v).toFixed(2)}`} />
          <Tooltip {...tip} formatter={(v) => `$${Number(v).toFixed(4)}`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="pipeline" name="Pipeline AI" stackId="a" fill="#5b3df5" isAnimationActive={false} />
          <Bar dataKey="ask" name="Ask Anchorline" stackId="a" fill="#c6f432" radius={[6, 6, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
