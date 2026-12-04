"use client";
import {
  ArrowRight,
  CheckCircle,
  Cloud,
  FileText,
  GitBranch,
  Network,
  Robot,
  ShieldWarning,
  Sparkle,
} from "@phosphor-icons/react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useState } from "react";
import {
  activity,
  agents,
  assessments,
  assets,
  connectors,
  findings,
  reports,
  severity,
} from "@/lib/demo";

type Section =
  | "assets"
  | "assessments"
  | "agents"
  | "findings"
  | "reports"
  | "connectors"
  | "settings";
function Badge({
  value,
  translation = "status",
}: {
  value: string;
  translation?: "status" | "terms";
}) {
  const t = useTranslations();
  return (
    <span className={`badge ${value.replaceAll(" ", "-")}`}>
      {t(`${translation}.${value}`)}
    </span>
  );
}
function Heading({
  section,
  action,
}: {
  section: Section;
  action?: React.ReactNode;
}) {
  const t = useTranslations();
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{t("common.demo")}</span>
        <h1 style={{ marginTop: 8 }}>{t(`pages.${section}.title`)}</h1>
        <p>{t(`pages.${section}.subtitle`)}</p>
      </div>
      {action}
    </div>
  );
}
function Stats({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="mini-stats">
      {items.map((item) => (
        <div className="panel mini-stat" key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}
function Table({
  title,
  columns,
  rows,
  filter = true,
}: {
  title: string;
  columns: string[];
  rows: React.ReactNode[][];
  filter?: boolean;
}) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const normalized = query.toLowerCase();
  const visible = rows.filter(
    (row) =>
      row
        .map((cell) => (typeof cell === "string" ? cell : ""))
        .join(" ")
        .toLowerCase()
        .includes(normalized) &&
      (status === "All" ||
        row.some(
          (cell) =>
            typeof cell === "object" &&
            cell !== null &&
            "props" in cell &&
            String(
              (cell as React.ReactElement<{ value: string }>).props.value,
            ) === status,
        )),
  );
  return (
    <div className="panel">
      <div className="panel-head" style={{ paddingBottom: 18 }}>
        <div>
          <h2>{title}</h2>
          <p>{t("common.demo")}</p>
        </div>
        <span className="badge">DEMO</span>
      </div>
      {filter && (
        <div className="toolbar">
          <input
            className="filter-input"
            placeholder={t("common.search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="filter-select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="All">{t("common.all")}</option>
            {[
              "Open",
              "In review",
              "Completed",
              "Pending",
              "Monitored",
              "Ready",
              "Draft",
            ].map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={String(row[0])}>
                {row.map((cell, i) => (
                  <td key={columns[i]}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && (
          <div className="empty-state">
            {t("common.empty")}
            <br />
            {t("common.emptyDescription")}
          </div>
        )}
      </div>
    </div>
  );
}
function Assets() {
  const t = useTranslations();
  return (
    <>
      <Heading section="assets" />
      <Stats
        items={[
          { label: t("pages.assets.total"), value: "1,284" },
          { label: t("pages.assets.production"), value: "846" },
          { label: t("pages.assets.critical"), value: "38" },
        ]}
      />
      <Table
        title={t("pages.assets.table")}
        columns={[
          t("common.asset"),
          t("common.type"),
          t("common.environment"),
          t("common.criticality"),
          t("common.status"),
        ]}
        rows={assets.map((a) => [
          a.name,
          a.type,
          <Badge key="env" value={a.environment} translation="terms" />,
          <Badge key="crit" value={a.criticality} translation="terms" />,
          <Badge key="status" value={a.status} />,
        ])}
      />
    </>
  );
}
function Assessments() {
  const t = useTranslations();
  return (
    <>
      <Heading section="assessments" />
      <Stats
        items={[
          { label: t("pages.assessments.total"), value: "24" },
          { label: t("pages.assessments.completed"), value: "18" },
          { label: t("pages.assessments.inReview"), value: "3" },
        ]}
      />
      <Table
        title={t("pages.assessments.table")}
        columns={[
          t("common.name"),
          t("pages.assessments.target"),
          t("common.status"),
          t("pages.assessments.progress"),
          t("common.date"),
        ]}
        rows={assessments.map((a) => [
          a.name,
          a.target,
          <Badge key="status" value={a.status} />,
          <div
            key="progress"
            style={{ display: "flex", alignItems: "center", gap: 8 }}
          >
            <span className="progress">
              <i style={{ width: `${a.progress}%` }} />
            </span>
            {a.progress}%
          </div>,
          a.date,
        ])}
      />
    </>
  );
}
function Findings() {
  const t = useTranslations();
  return (
    <>
      <Heading section="findings" />
      <Stats
        items={severity.slice(0, 3).map((s) => ({
          label: t(`overview.${s.key}`),
          value: String(s.value),
        }))}
      />
      <Table
        title={t("pages.findings.table")}
        columns={[
          "ID",
          t("pages.findings.finding"),
          t("common.asset"),
          t("common.criticality"),
          t("common.status"),
        ]}
        rows={findings.map((f) => [
          f.id,
          f.title,
          f.asset,
          <Badge key="severity" value={f.severity} translation="terms" />,
          <Badge key="status" value={f.status} />,
        ])}
      />
      <div className="panel setting-panel" style={{ marginTop: 18 }}>
        <h2>{t("pages.findings.evidence")}</h2>
        <p>{t("pages.findings.evidenceBody")}</p>
        <button type="button" className="primary-btn" disabled>
          {t("common.notAvailable")}
        </button>
      </div>
    </>
  );
}
function Reports() {
  const t = useTranslations();
  return (
    <>
      <Heading
        section="reports"
        action={
          <button type="button" className="primary-btn" disabled>
            <FileText size={15} />
            {t("pages.reports.generate")}
          </button>
        }
      />
      <Table
        title={t("pages.reports.table")}
        columns={[
          t("common.name"),
          t("common.type"),
          t("common.date"),
          t("common.status"),
        ]}
        rows={reports.map((r) => [
          r.name,
          <Badge key="type" value={r.type} translation="terms" />,
          r.date,
          <Badge key="status" value={r.status} />,
        ])}
      />
    </>
  );
}
function Agents() {
  const t = useTranslations();
  const icons = [Sparkle, ShieldWarning, CheckCircle, FileText];
  const [selected, setSelected] = useState(0);
  return (
    <>
      <Heading section="agents" />
      <div className="agent-cards">
        {agents.map((a, i) => {
          const Icon = icons[i];
          return (
            <button
              type="button"
              className="panel agent-card"
              style={{
                textAlign: "left",
                borderColor: selected === i ? "var(--primary)" : undefined,
              }}
              onClick={() => setSelected(i)}
              key={a.key}
            >
              <span className="agent-icon">
                <Icon size={21} />
              </span>
              <h3>{t(`agents.${a.key}`)}</h3>
              <p>{t(`agents.${a.key}Desc`)}</p>
              <span className="badge Monitored">{t("agents.operational")}</span>
            </button>
          );
        })}
      </div>
      <div className="panel workflow">
        <div className="panel-head" style={{ padding: 0 }}>
          <div>
            <h2>{t("agents.workflow")}</h2>
            <p>{t("agents.workflowDesc")}</p>
          </div>
          <span className="badge">DEMO</span>
        </div>
        <div className="workflow-line">
          {agents.map((a, i) => {
            const Icon = icons[i];
            return (
              <div key={a.key} style={{ display: "contents" }}>
                {i > 0 && <div className="flow-arrow" />}
                <div className="workflow-step">
                  <span className="agent-icon">
                    <Icon size={18} />
                  </span>
                  <span>{t(`agents.${a.key}`)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="grid-bottom">
        <div className="panel setting-panel">
          <h2>
            {t("agents.detail")}: {t(`agents.${agents[selected].key}`)}
          </h2>
          <p>{t(`agents.${agents[selected].key}Desc`)}</p>
          <span className="badge Monitored">{t("agents.operational")}</span>
        </div>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>{t("agents.activity")}</h2>
              <p>{t("common.demo")}</p>
            </div>
          </div>
          <div className="timeline">
            {activity.slice(0, 3).map((a) => (
              <div className="timeline-row" key={a.key}>
                <span className="timeline-icon">
                  <Robot size={15} />
                </span>
                <div className="timeline-text">
                  <strong>{t(`overview.activity.${a.key}`)}</strong>
                  <span>DEMO</span>
                </div>
                <span className="timeline-time">{a.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
function Connectors() {
  const t = useTranslations();
  const icons = [Cloud, GitBranch, Network];
  return (
    <>
      <Heading section="connectors" />
      <div className="panel setting-panel" style={{ marginBottom: 18 }}>
        <h2>{t("pages.connectors.available")}</h2>
        <p>{t("pages.connectors.availableSub")}</p>
      </div>
      <div
        className="agent-cards"
        style={{ gridTemplateColumns: "repeat(3,1fr)" }}
      >
        {connectors.map((c, i) => {
          const Icon = icons[i];
          return (
            <div className="panel agent-card" key={c.name}>
              <span className="agent-icon">
                <Icon size={21} />
              </span>
              <h3>{c.name}</h3>
              <p>{t(`terms.${c.environment}`)}</p>
              <span className="badge">{t("common.comingSoon")}</span>
              <div style={{ marginTop: 18 }}>
                <button type="button" className="primary-btn" disabled>
                  {t("pages.connectors.configure")}
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
function Settings() {
  const t = useTranslations();
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  const changeLocale = (value: string) => {
    document.cookie = `mas-locale=${value};path=/;max-age=31536000;samesite=lax`;
    window.location.reload();
  };
  return (
    <>
      <Heading section="settings" />
      <div className="settings-grid">
        <div className="panel setting-panel">
          <h2>{t("pages.settings.appearance")}</h2>
          <p>{t("pages.settings.appearanceSub")}</p>
          <div className="setting-row">
            <span>{t("common.theme")}</span>
            <select
              className="select-control"
              value={theme ?? "dark"}
              onChange={(e) => setTheme(e.target.value)}
            >
              <option value="dark">{t("common.dark")}</option>
              <option value="light">{t("common.light")}</option>
              <option value="system">{t("common.system")}</option>
            </select>
          </div>
        </div>
        <div className="panel setting-panel">
          <h2>{t("pages.settings.language")}</h2>
          <p>{t("pages.settings.languageSub")}</p>
          <div className="setting-row">
            <span>{t("common.language")}</span>
            <select
              className="select-control"
              value={locale}
              onChange={(e) => changeLocale(e.target.value)}
            >
              <option value="en">English</option>
              <option value="pt-BR">Português (BR)</option>
            </select>
          </div>
        </div>
        <div className="panel setting-panel">
          <h2>{t("pages.settings.organization")}</h2>
          <p>{t("pages.settings.organizationSub")}</p>
          <div className="setting-row">
            <span>{t("pages.settings.orgName")}</span>
            <strong>{t("common.organization")}</strong>
          </div>
          <div className="setting-row">
            <span>{t("pages.settings.workspaceMode")}</span>
            <span className="badge">DEMO</span>
          </div>
        </div>
        <div className="panel setting-panel">
          <h2>{t("pages.settings.ai")}</h2>
          <p>{t("pages.settings.aiSub")}</p>
          <button type="button" className="primary-btn" disabled>
            {t("common.notAvailable")}
          </button>
        </div>
      </div>
    </>
  );
}
export function FeaturePage({ section }: { section: Section }) {
  switch (section) {
    case "assets":
      return <Assets />;
    case "assessments":
      return <Assessments />;
    case "agents":
      return <Agents />;
    case "findings":
      return <Findings />;
    case "reports":
      return <Reports />;
    case "connectors":
      return <Connectors />;
    case "settings":
      return <Settings />;
  }
}
