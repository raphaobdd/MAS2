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
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SeverityChart } from "@/components/shared/charts";
import { Globe } from "@/components/shared/globe";
import { Card } from "@/components/ui/card";
import { ChartContainer } from "@/components/ui/chart";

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
  risk: {
    openBySeverity: Breakdown[];
    byCategory: Breakdown[];
    byReview: Breakdown[];
    byResolution: Breakdown[];
    byOrigin: Breakdown[];
    byClassification: Breakdown[];
    affectedCriticality: Breakdown[];
    topAssets: {
      id: string;
      name: string;
      criticality: string;
      value: number;
    }[];
    history: { month: string; value: number }[];
    averageResolutionDays: number | null;
  };
};
const colors: Record<string, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Medium: "#f59e0b",
  Low: "#6396a5",
  Informational: "#8f8279",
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
          <div className="eyebrow">MARS / INTELLIGENT SECURITY OPERATIONS</div>
          <h1>
            {pt
              ? "Segurança além da superfície"
              : "Security beyond the surface"}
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
          <section className="panel setting-panel operational-next-step">
            <h2>{pt ? "Próximo passo" : "Next step"}</h2>
            {data.assets === 0 ? (
              <p>
                {pt
                  ? "Cadastre um ativo para iniciar uma avaliação."
                  : "Register an asset to begin an assessment."}{" "}
                <Link href="/assets">
                  {pt ? "Abrir ativos" : "Open assets"} →
                </Link>
              </p>
            ) : data.assessments === 0 ? (
              <p>
                {pt
                  ? "Crie uma avaliação, revise o plano e solicite a aprovação."
                  : "Create an assessment, review the plan and request approval."}{" "}
                <Link href="/assessments">
                  {pt ? "Abrir avaliações" : "Open assessments"} →
                </Link>
              </p>
            ) : data.reports === 0 ? (
              <p>
                {pt
                  ? "Acompanhe os agentes, revise as evidências e os achados, depois gere o relatório."
                  : "Follow the agents, review evidence and findings, then generate a report."}{" "}
                <Link href="/agents">
                  {pt ? "Abrir agentes" : "Open agents"} →
                </Link>
              </p>
            ) : (
              <p>
                {pt
                  ? "Revise os achados e exporte os relatórios em PDF ou JSON."
                  : "Review findings and export reports as PDF or JSON."}{" "}
                <Link href="/reports">
                  {pt ? "Abrir relatórios" : "Open reports"} →
                </Link>
              </p>
            )}
          </section>
          <section className="metrics">
            {metrics.map(({ label, value, icon: Icon, href }) => (
              <Card className="metric" key={label}>
                <Link href={href} className="metric-link">
                  <div className="metric-top">
                    <span>{label}</span>
                    <span className="metric-icon">
                      <Icon size={18} />
                    </span>
                  </div>
                  <div className="metric-value">{value}</div>
                </Link>
              </Card>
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
                      ? "Registros de todas as origens"
                      : "Records from all sources"}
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
                  <ChartContainer
                    config={{
                      value: {
                        label: pt ? "Ativos" : "Assets",
                        color: "var(--primary)",
                      },
                    }}
                    className="h-full w-full"
                  >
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
                        fill="var(--primary)"
                        radius={[0, 5, 5, 0]}
                      />
                    </BarChart>
                  </ChartContainer>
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
          <section className="risk-analytics-grid">
            <div className="panel risk-panel">
              <h2>
                {pt
                  ? "Achados abertos por severidade"
                  : "Open findings by severity"}
              </h2>
              <div className="legend">
                {data.risk.openBySeverity.length ? (
                  data.risk.openBySeverity.map((item) => (
                    <div className="legend-row" key={item.key}>
                      <i
                        className="legend-dot"
                        style={{ background: colors[item.key] ?? "#7894ac" }}
                      />
                      <span>{item.key}</span>
                      <strong>{item.value}</strong>
                    </div>
                  ))
                ) : (
                  <p>{pt ? "Nenhum achado aberto." : "No open findings."}</p>
                )}
              </div>
            </div>
            <div className="panel risk-panel">
              <h2>
                {pt
                  ? "Ativos afetados por criticidade"
                  : "Affected assets by criticality"}
              </h2>
              <div className="legend">
                {data.risk.affectedCriticality.length ? (
                  data.risk.affectedCriticality.map((item) => (
                    <div className="legend-row" key={item.key}>
                      <span>{item.key}</span>
                      <strong>{item.value}</strong>
                    </div>
                  ))
                ) : (
                  <p>{pt ? "Sem dados." : "No data."}</p>
                )}
              </div>
            </div>
            {[
              [pt ? "Categorias" : "Categories", data.risk.byCategory],
              [pt ? "Revisão" : "Review", data.risk.byReview],
              [pt ? "Resolução" : "Resolution", data.risk.byResolution],
              [pt ? "Origem" : "Origin", data.risk.byOrigin],
              [
                pt ? "Grau de verificação" : "Verification",
                data.risk.byClassification,
              ],
            ].map(([title, rows]) => (
              <div className="panel risk-panel" key={title as string}>
                <h2>{title as string}</h2>
                <div className="legend">
                  {(rows as Breakdown[]).length ? (
                    (rows as Breakdown[]).map((item) => (
                      <div className="legend-row" key={item.key}>
                        <span>{item.key}</span>
                        <strong>{item.value}</strong>
                      </div>
                    ))
                  ) : (
                    <p>{pt ? "Sem dados." : "No data."}</p>
                  )}
                </div>
              </div>
            ))}
            <div className="panel risk-panel">
              <h2>
                {pt
                  ? "Ativos com mais achados abertos"
                  : "Assets with most open findings"}
              </h2>
              <div className="legend">
                {data.risk.topAssets.length ? (
                  data.risk.topAssets.map((item) => (
                    <div className="legend-row" key={item.id}>
                      <span>
                        {item.name} · {item.criticality}
                      </span>
                      <strong>{item.value}</strong>
                    </div>
                  ))
                ) : (
                  <p>{pt ? "Sem dados." : "No data."}</p>
                )}
              </div>
            </div>
            <div className="panel risk-panel">
              <h2>{pt ? "Evolução de eventos" : "Event history"}</h2>
              {data.risk.history.length >= 2 ? (
                <div style={{ height: 190 }}>
                  <ChartContainer
                    config={{
                      value: {
                        label: pt ? "Eventos" : "Events",
                        color: "var(--primary)",
                      },
                    }}
                    className="h-full w-full"
                  >
                    <LineChart data={data.risk.history}>
                      <CartesianGrid stroke="var(--border)" />
                      <XAxis dataKey="month" stroke="var(--muted)" />
                      <YAxis allowDecimals={false} stroke="var(--muted)" />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="var(--primary)"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ChartContainer>
                </div>
              ) : (
                <p>
                  {pt
                    ? "Histórico insuficiente para tendência."
                    : "Insufficient history for a trend."}
                </p>
              )}
              <small>
                {pt ? "Tempo médio de resolução" : "Average resolution time"}:{" "}
                {data.risk.averageResolutionDays === null
                  ? pt
                    ? "indisponível"
                    : "unavailable"
                  : `${data.risk.averageResolutionDays} ${pt ? "dias" : "days"}`}
              </small>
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
