"use client";

import {
  ArrowRight,
  Cube,
  FileText,
  Scan,
  ShieldWarning,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SeverityChart } from "@/components/shared/charts";
import { Globe } from "@/components/shared/globe";

type Breakdown = { key: string; value: number };
type Activity = {
  id: string;
  action: string;
  resource: string;
  createdAt: string;
};
type Dashboard = {
  organization: string;
  assets: number;
  assetsByType: Breakdown[];
  assetsByCriticality: Breakdown[];
  assessments: number;
  findings: number;
  findingsBySeverity: Breakdown[];
  reports: number;
  activity: Activity[];
};
const colors: Record<string, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Medium: "#f59e0b",
  Low: "#427bff",
};

export function OperationalDashboard() {
  const pt = useLocale() === "pt-BR";
  const [data, setData] = useState<Dashboard>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/dashboard", { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error ?? "Could not load dashboard");
        return result;
      })
      .then(setData)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(String(cause));
      });
    return () => controller.abort();
  }, []);
  const metrics = data
    ? [
        {
          label: pt ? "Ativos" : "Assets",
          value: data.assets,
          icon: Cube,
          href: "/assets",
        },
        {
          label: pt ? "Avaliações registradas" : "Registered assessments",
          value: data.assessments,
          icon: Scan,
          href: "/assessments",
        },
        {
          label: pt ? "Achados registrados" : "Recorded findings",
          value: data.findings,
          icon: ShieldWarning,
          href: "/findings",
        },
        {
          label: pt ? "Relatórios disponíveis" : "Available reports",
          value: data.reports,
          icon: FileText,
          href: "/reports",
        },
      ]
    : [];
  const severity = (data?.findingsBySeverity ?? []).map((item) => ({
    ...item,
    color: colors[item.key] ?? "#94a3b8",
  }));
  return (
    <>
      <section className="hero">
        <Globe />
        <div className="hero-content">
          <div className="eyebrow">MAS 2.0 · ENTERPRISE</div>
          <h1>
            {pt
              ? "Visibilidade para sua operação"
              : "Visibility for your operation"}
          </h1>
          <p>
            {data?.organization ??
              (pt
                ? "Dados reais da sua organização"
                : "Real data for your organization")}
          </p>
          <Link className="primary-btn" href="/assets">
            {pt ? "Gerenciar ativos" : "Manage assets"}
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>
      <div className="page-heading">
        <div>
          <span className="eyebrow">LIVE DATA</span>
          <h1>{pt ? "Visão geral" : "Overview"}</h1>
          <p>
            {pt
              ? "Registros da organização ativa"
              : "Records from the active organization"}
          </p>
        </div>
      </div>
      {error && <output className="form-error">{error}</output>}
      {!data ? (
        <div className="panel setting-panel">
          {pt ? "Carregando indicadores…" : "Loading indicators…"}
        </div>
      ) : (
        <>
          <section className="metrics">
            {metrics.map(({ label, value, icon: Icon, href }) => (
              <Link className="panel metric" href={href} key={label}>
                <div className="metric-top">
                  <span>{label}</span>
                  <span className="metric-icon">
                    <Icon size={18} />
                  </span>
                </div>
                <div className="metric-value">{value}</div>
              </Link>
            ))}
          </section>
          <section className="grid-analytics">
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>
                    {pt ? "Achados por severidade" : "Findings by severity"}
                  </h2>
                  <p>
                    {pt
                      ? "Achados registrados manualmente"
                      : "Manually recorded findings"}
                  </p>
                </div>
              </div>
              {data.findings ? (
                <div className="severity-layout">
                  <div className="donut-wrap">
                    <SeverityChart data={severity} />
                    <div className="donut-center">
                      <strong>{data.findings}</strong>
                      <span>{pt ? "achados" : "findings"}</span>
                    </div>
                  </div>
                  <div className="legend">
                    {severity.map((item) => (
                      <div className="legend-row" key={item.key}>
                        <i
                          className="legend-dot"
                          style={{ background: item.color }}
                        />
                        <span>{item.key}</span>
                        <strong>{item.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="empty-state">
                  {pt ? "Nenhum achado registrado." : "No findings recorded."}
                </div>
              )}
            </div>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>{pt ? "Ativos por tipo" : "Assets by type"}</h2>
                  <p>{pt ? "Inventário ativo" : "Current inventory"}</p>
                </div>
              </div>
              {data.assets ? (
                <div className="chart-area" style={{ height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.assetsByType}
                      layout="vertical"
                      margin={{ left: 30, right: 20 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        stroke="var(--muted)"
                      />
                      <YAxis
                        dataKey="key"
                        type="category"
                        width={110}
                        stroke="var(--muted)"
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="value"
                        fill="#427bff"
                        radius={[0, 5, 5, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="empty-state">
                  {pt
                    ? "Cadastre o primeiro ativo para ver a distribuição."
                    : "Register the first asset to see the breakdown."}
                </div>
              )}
            </div>
          </section>
          <section className="grid-bottom">
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>
                    {pt ? "Ativos por criticidade" : "Assets by criticality"}
                  </h2>
                  <p>
                    {pt
                      ? "Classificação informada no cadastro"
                      : "Classification provided at registration"}
                  </p>
                </div>
              </div>
              <div className="legend" style={{ padding: 20 }}>
                {data.assetsByCriticality.length ? (
                  data.assetsByCriticality.map((item) => (
                    <div className="legend-row" key={item.key}>
                      <i
                        className="legend-dot"
                        style={{ background: colors[item.key] ?? "#94a3b8" }}
                      />
                      <span>{item.key}</span>
                      <strong>{item.value}</strong>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    {pt ? "Sem dados." : "No data."}
                  </div>
                )}
              </div>
            </div>
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>{pt ? "Atividade recente" : "Recent activity"}</h2>
                  <p>
                    {pt
                      ? "Eventos registrados na organização"
                      : "Events recorded in the organization"}
                  </p>
                </div>
              </div>
              <div className="timeline">
                {data.activity.length ? (
                  data.activity.map((event) => (
                    <div className="timeline-row" key={event.id}>
                      <span className="timeline-icon">
                        <Cube size={15} />
                      </span>
                      <div className="timeline-text">
                        <strong>{event.action}</strong>
                        <span>{event.resource}</span>
                      </div>
                      <span className="timeline-time">
                        {new Date(event.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    {pt ? "Nenhuma atividade ainda." : "No activity yet."}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}
