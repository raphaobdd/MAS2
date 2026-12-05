"use client";
import {
  ArrowRight,
  Cube,
  FileText,
  Robot,
  Scan,
  ShieldWarning,
  Sparkle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PostureChart, SeverityChart } from "@/components/shared/charts";
import { Globe } from "@/components/shared/globe";
import { activity, agents, metrics, severity } from "@/lib/demo";

const icons = [Cube, ShieldWarning, Scan, Robot];
const agentIcons = [Sparkle, ShieldWarning, Scan, FileText];
export default function Overview() {
  const t = useTranslations();
  const total = severity.reduce((sum, item) => sum + item.value, 0);
  return (
    <>
      <section className="hero">
        <Globe />
        <div className="hero-content">
          <div className="eyebrow">{t("overview.eyebrow")}</div>
          <h1>{t("overview.title")}</h1>
          <p>{t("overview.subtitle")}</p>
          <Link className="primary-btn" href="/assets">
            {t("overview.heroAction")}
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t("common.demo")}</span>
          <h1 style={{ marginTop: 8 }}>{t("nav.overview")}</h1>
        </div>
        <span className="badge">{t("overview.period")}</span>
      </div>
      <section className="metrics">
        {metrics.map((metric, index) => {
          const Icon = icons[index];
          return (
            <div className="panel metric" key={metric.key}>
              <div className="metric-top">
                <span>{t(`overview.${metric.key}`)}</span>
                <span className="metric-icon">
                  <Icon size={18} />
                </span>
              </div>
              <div className="metric-value">{metric.value}</div>
              <div className="metric-change">{metric.change}</div>
            </div>
          );
        })}
      </section>
      <section className="grid-analytics">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>{t("overview.severity")}</h2>
              <p>{t("overview.severitySub")}</p>
            </div>
            <span className="badge">DEMO</span>
          </div>
          <div className="severity-layout">
            <div className="donut-wrap">
              <SeverityChart />
              <div className="donut-center">
                <strong>{total}</strong>
                <span>{t("overview.total")}</span>
              </div>
            </div>
            <div className="legend">
              {severity.map((item) => (
                <div className="legend-row" key={item.key}>
                  <i
                    className="legend-dot"
                    style={{ background: item.color }}
                  />
                  <span>{t(`overview.${item.key}`)}</span>
                  <strong>{item.value}</strong>
                  <small>{Math.round((item.value / total) * 100)}%</small>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>{t("overview.posture")}</h2>
              <p>{t("overview.postureSub")}</p>
            </div>
            <span className="badge">DEMO</span>
          </div>
          <div className="posture-score">
            <strong>
              84<span>/100</span>
            </strong>
            <span className="delta">↑ 6.2% {t("overview.previous")}</span>
          </div>
          <p className="score-note">{t("overview.scoreNote")}</p>
          <div className="chart-area">
            <PostureChart />
          </div>
        </div>
      </section>
      <section className="grid-bottom">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>{t("overview.aiAgents")}</h2>
              <p>{t("overview.aiAgentsSub")}</p>
            </div>
            <Link href="/agents" className="small-link">
              {t("common.viewAll")} →
            </Link>
          </div>
          <div className="agent-list">
            {agents.map((agent, index) => {
              const Icon = agentIcons[index];
              return (
                <div className="agent-row" key={agent.key}>
                  <span className="agent-icon">
                    <Icon size={17} />
                  </span>
                  <div className="agent-text">
                    <strong>{t(`agents.${agent.key}`)}</strong>
                    <p>{t(`agents.${agent.key}Desc`)}</p>
                  </div>
                  <svg className="spark" viewBox="0 0 75 27" aria-hidden="true">
                    <polyline
                      fill="none"
                      stroke="#427bff"
                      strokeWidth="2"
                      points={agent.activity
                        .map((n, i) => `${i * 12},${27 - n * 2}`)
                        .join(" ")}
                    />
                  </svg>
                  <i className="status-dot" />
                </div>
              );
            })}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>{t("overview.recent")}</h2>
              <p>{t("overview.recentSub")}</p>
            </div>
          </div>
          <div className="timeline">
            {activity.map((item, index) => {
              const Icon = [Scan, ShieldWarning, Cube, FileText][index];
              return (
                <div className="timeline-row" key={item.key}>
                  <span className="timeline-icon">
                    <Icon size={15} />
                  </span>
                  <div className="timeline-text">
                    <strong>{t(`overview.activity.${item.key}`)}</strong>
                    <span>
                      {t(`overview.category.${item.category}`)} · DEMO
                    </span>
                  </div>
                  <span className="timeline-time">{item.time}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
