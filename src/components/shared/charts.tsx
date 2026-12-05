"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { posture, severity } from "@/lib/demo";
export function SeverityChart({
  data = severity,
}: {
  data?: readonly { key: string; value: number; color: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={[...data]}
          dataKey="value"
          nameKey="key"
          innerRadius={60}
          outerRadius={80}
          stroke="none"
          paddingAngle={3}
          isAnimationActive={false}
        >
          {data.map((entry) => (
            <Cell key={entry.key} fill={entry.color} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}
export function PostureChart() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={posture}
        margin={{ top: 20, right: 10, left: -25, bottom: 0 }}
      >
        <defs>
          <linearGradient id="postureFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#427bff" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#427bff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="var(--border)"
          strokeDasharray="3 5"
        />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted)", fontSize: 10 }}
        />
        <YAxis
          domain={[60, 100]}
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted)", fontSize: 10 }}
        />
        <Tooltip
          contentStyle={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            color: "var(--foreground)",
            fontSize: 12,
          }}
        />
        <Area
          type="monotone"
          dataKey="value"
          stroke="#427bff"
          strokeWidth={2.5}
          fill="url(#postureFill)"
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
