"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Finding = {
  id: string;
  title: string;
  category: string;
  severity: string;
  confidence: string;
  classification: string;
  reviewState: string;
  status: string;
  assetId: string;
  assetName: string;
  assetCriticality: string;
  origin: string;
  lastObservedAt: string;
  occurrenceCount: number;
};
type Data = {
  items: Finding[];
  total: number;
  page: number;
  pageSize: number;
  indicators: {
    severity: { key: string; value: number }[];
    status: { key: string; value: number }[];
    review: { key: string; value: number }[];
  };
};
type Asset = { id: string; name: string };
type Assessment = { id: string; name: string; assetId: string };
const severities = ["Critical", "High", "Medium", "Low", "Informational"];
export function FindingsCenter() {
  const pt = useLocale() === "pt-BR";
  const [data, setData] = useState<Data | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [role, setRole] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({
    q: "",
    assetId: "",
    assessmentId: "",
    severity: "",
    confidence: "",
    origin: "",
    reviewState: "",
    status: "",
    order: "newest",
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [manual, setManual] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({
    assetId: "",
    title: "",
    description: "",
    category: "",
    severity: "Low",
    severityRationale: "",
    impact: "",
    recommendation: "",
  });
  const query = new URLSearchParams({
    ...filters,
    page: String(page),
    pageSize: "20",
  }).toString();
  useEffect(() => {
    Promise.all([
      fetch("/api/resources/assets").then((r) => r.json()),
      fetch("/api/resources/assessments").then((r) => r.json()),
      fetch("/api/organization").then((r) => r.json()),
    ])
      .then(([a, b, o]) => {
        setAssets(Array.isArray(a) ? a : []);
        setAssessments(Array.isArray(b) ? b : []);
        setRole(o.role ?? "");
      })
      .catch((cause) => setError(String(cause)));
  }, []);
  useEffect(() => {
    void refresh;
    let active = true;
    setLoading(true);
    fetch(`/api/findings?${query}`)
      .then(async (response) => {
        const value = await response.json();
        if (!response.ok) throw new Error(value.error ?? "Request failed");
        return value;
      })
      .then((value) => {
        if (active) {
          setData(value);
          setError("");
        }
      })
      .catch((cause) => {
        if (active) setError(String(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, refresh]);
  function update(key: string, value: string) {
    setFilters((old) => ({ ...old, [key]: value }));
    setPage(1);
  }
  async function create() {
    setError("");
    const response = await fetch("/api/findings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    const value = await response.json();
    if (!response.ok) {
      setError(value.error ?? "Request failed");
      return;
    }
    setManual(false);
    setRefresh((v) => v + 1);
  }
  const canWrite = role === "OWNER" || role === "ADMIN" || role === "ANALYST";
  return (
    <main className="risk-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">MAS 2.0 · RISK OPERATIONS</span>
          <h1>{pt ? "Central de Achados" : "Findings Center"}</h1>
          <p>
            {pt
              ? "Observações, revisão humana e resolução com histórico verificável."
              : "Observations, human review and resolution with an audit trail."}
          </p>
        </div>
        <div className="risk-actions">
          <a className="small-link" href={`/api/findings/export?${query}`}>
            {pt ? "Exportar CSV" : "Export CSV"}
          </a>
          {canWrite && (
            <Button onClick={() => setManual((v) => !v)}>
              {pt ? "Novo achado" : "New finding"}
            </Button>
          )}
        </div>
      </header>
      {error && (
        <div className="engine-error" role="alert">
          {error}
        </div>
      )}
      {manual && (
        <section className="panel risk-panel">
          <h2>{pt ? "Observação manual" : "Manual observation"}</h2>
          <div className="risk-filters">
            <select
              value={form.assetId}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
            >
              <option value="">{pt ? "Ativo" : "Asset"}</option>
              {assets.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {[
              "title",
              "category",
              "description",
              "severityRationale",
              "impact",
              "recommendation",
            ].map((field) => (
              <input
                key={field}
                placeholder={field}
                value={form[field] ?? ""}
                onChange={(e) => setForm({ ...form, [field]: e.target.value })}
              />
            ))}
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
            >
              {severities.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <Button
              onClick={create}
              disabled={
                !form.assetId ||
                !form.title ||
                !form.description ||
                !form.severityRationale ||
                !form.category
              }
            >
              {pt ? "Registrar" : "Record"}
            </Button>
          </div>
        </section>
      )}
      <section className="risk-indicators">
        {severities.map((level) => (
          <div className="panel risk-indicator" key={level}>
            <span>{level}</span>
            <strong>
              {data?.indicators.severity.find((item) => item.key === level)
                ?.value ?? 0}
            </strong>
          </div>
        ))}
      </section>
      <section className="panel risk-panel">
        <div className="risk-filters">
          <input
            aria-label={pt ? "Pesquisar" : "Search"}
            placeholder={pt ? "Pesquisar título" : "Search title"}
            value={filters.q}
            onChange={(e) => update("q", e.target.value)}
          />
          <select
            value={filters.assetId}
            onChange={(e) => update("assetId", e.target.value)}
          >
            <option value="">{pt ? "Todos os ativos" : "All assets"}</option>
            {assets.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            value={filters.assessmentId}
            onChange={(e) => update("assessmentId", e.target.value)}
          >
            <option value="">
              {pt ? "Todas as avaliações" : "All assessments"}
            </option>
            {assessments
              .filter((a) => !filters.assetId || a.assetId === filters.assetId)
              .map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          {[
            ["severity", pt ? "Severidade" : "Severity", severities],
            [
              "confidence",
              pt ? "Confiança" : "Confidence",
              ["Low", "Medium", "High"],
            ],
            [
              "reviewState",
              pt ? "Revisão" : "Review",
              ["Pending Review", "Confirmed", "Inconclusive", "False Positive"],
            ],
            [
              "status",
              pt ? "Resolução" : "Resolution",
              ["Open", "In Progress", "Resolved", "Risk Accepted"],
            ],
            [
              "origin",
              pt ? "Origem" : "Origin",
              ["manual", "web.security_headers"],
            ],
          ].map(([key, label, options]) => (
            <select
              key={key as string}
              value={filters[key as string]}
              onChange={(e) => update(key as string, e.target.value)}
            >
              <option value="">{label as string}</option>
              {(options as string[]).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ))}
          <select
            value={filters.order}
            onChange={(e) => update("order", e.target.value)}
          >
            <option value="newest">{pt ? "Mais recentes" : "Newest"}</option>
            <option value="oldest">{pt ? "Mais antigos" : "Oldest"}</option>
          </select>
        </div>
      </section>
      <section className="panel risk-panel">
        <div className="panel-head">
          <h2>{pt ? "Resultados" : "Results"}</h2>
          <span className="badge">{data?.total ?? 0}</span>
        </div>
        {loading ? (
          <p>{pt ? "Carregando…" : "Loading…"}</p>
        ) : !data?.items.length ? (
          <p className="risk-empty">
            {pt
              ? "Nenhum achado corresponde aos filtros."
              : "No findings match these filters."}
          </p>
        ) : (
          <div className="risk-list">
            {data.items.map((finding) => (
              <Link
                href={`/findings/${finding.id}`}
                className="risk-row"
                key={finding.id}
              >
                <span
                  className={`risk-severity risk-${finding.severity.toLowerCase()}`}
                >
                  {finding.severity}
                </span>
                <div>
                  <strong>{finding.title}</strong>
                  <small>
                    {finding.assetName} · {finding.category} · {finding.origin}{" "}
                    · {pt ? "ocorrências" : "occurrences"}:{" "}
                    {finding.occurrenceCount}
                  </small>
                </div>
                <span>
                  {finding.reviewState}
                  <br />
                  {finding.status}
                </span>
                <time>
                  {new Date(finding.lastObservedAt).toLocaleDateString(
                    pt ? "pt-BR" : "en-US",
                  )}
                </time>
              </Link>
            ))}
          </div>
        )}
        <div className="risk-pagination">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {pt ? "Anterior" : "Previous"}
          </Button>
          <span>
            {page} / {Math.max(1, Math.ceil((data?.total ?? 0) / 20))}
          </span>
          <Button
            variant="outline"
            disabled={page * 20 >= (data?.total ?? 0)}
            onClick={() => setPage(page + 1)}
          >
            {pt ? "Próxima" : "Next"}
          </Button>
        </div>
      </section>
      <p className="risk-note">
        <Link href="/evidence">
          {pt
            ? "Explorar evidências técnicas →"
            : "Explore technical evidence →"}
        </Link>
      </p>
    </main>
  );
}
