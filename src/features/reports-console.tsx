"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { type ReportSnapshot, reportText } from "@/lib/reporting";

type Assessment = { id: string; name: string };
type Report = {
  id: string;
  name: string;
  type: string;
  status: string;
  assessmentId: string | null;
  createdAt: string;
  versions: {
    id: string;
    version: number;
    language: string;
    createdAt: string;
    contentHash: string;
  }[];
};
export function ReportsConsole() {
  const pt = useLocale() === "pt-BR";
  const [reports, setReports] = useState<Report[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selected, setSelected] = useState("");
  const [assessmentId, setAssessmentId] = useState("");
  const [type, setType] = useState<"Executive" | "Technical">("Executive");
  const [language, setLanguage] = useState<"pt-BR" | "en">(pt ? "pt-BR" : "en");
  const [versionId, setVersionId] = useState("");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    void refresh;
    let active = true;
    setLoading(true);
    Promise.all([
      fetch("/api/reports").then((r) => r.json()),
      fetch("/api/resources/assessments").then((r) => r.json()),
    ])
      .then(([rows, list]) => {
        if (!active) return;
        setReports(Array.isArray(rows) ? rows : []);
        setAssessments(Array.isArray(list) ? list : []);
        setSelected(
          (old) => old || (Array.isArray(rows) ? (rows[0]?.id ?? "") : ""),
        );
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
  }, [refresh]);
  const current = reports.find((item) => item.id === selected);
  useEffect(() => {
    if (!current?.versions.length) {
      setVersionId("");
      setPreview(
        current?.status === "Ready"
          ? pt
            ? "Relatório legado sem snapshot versionado."
            : "Legacy report without a versioned snapshot."
          : "",
      );
      return;
    }
    const id = current.versions.some((item) => item.id === versionId)
      ? versionId
      : current.versions[0].id;
    setVersionId(id);
    fetch(`/api/reports/${current.id}/export?versionId=${id}&format=json`)
      .then((r) => r.json())
      .then((value) => setPreview(reportText(value.snapshot as ReportSnapshot)))
      .catch((cause) => setError(String(cause)));
  }, [current?.id, current?.versions, current?.status, versionId, pt]);
  async function generate(newVersion: boolean) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          assessmentId: newVersion ? current?.assessmentId : assessmentId,
          reportId: newVersion ? current?.id : undefined,
          type: newVersion ? current?.type : type,
          language,
        }),
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error ?? "Request failed");
      setSelected(value.reportId);
      setVersionId(value.versionId);
      setRefresh((v) => v + 1);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="risk-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">MAS 2.0 · PROFESSIONAL REPORTS</span>
          <h1>{pt ? "Relatórios" : "Reports"}</h1>
          <p>
            {pt
              ? "Versões imutáveis, fatos do banco e PDFs prontos para impressão."
              : "Immutable versions, database facts and print-ready PDFs."}
          </p>
        </div>
      </header>
      {error && (
        <div className="engine-error" role="alert">
          {error}
        </div>
      )}
      <section className="panel risk-panel">
        <h2>{pt ? "Gerar relatório" : "Generate report"}</h2>
        <div className="risk-filters">
          <select
            value={assessmentId}
            onChange={(e) => setAssessmentId(e.target.value)}
          >
            <option value="">
              {pt ? "Selecione uma avaliação" : "Select an assessment"}
            </option>
            {assessments.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
          >
            <option value="Executive">{pt ? "Executivo" : "Executive"}</option>
            <option value="Technical">{pt ? "Técnico" : "Technical"}</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as typeof language)}
          >
            <option value="pt-BR">Português</option>
            <option value="en">English</option>
          </select>
          <Button
            disabled={!assessmentId || busy}
            onClick={() => generate(false)}
          >
            {busy
              ? pt
                ? "Gerando…"
                : "Generating…"
              : pt
                ? "Gerar"
                : "Generate"}
          </Button>
        </div>
      </section>
      <div className="risk-detail-grid">
        <section className="panel risk-panel">
          <h2>{pt ? "Histórico de relatórios" : "Report history"}</h2>
          {loading ? (
            <p>{pt ? "Carregando…" : "Loading…"}</p>
          ) : reports.length ? (
            <div className="risk-list">
              {reports.map((item) => (
                <button
                  type="button"
                  className={`risk-row risk-row-button risk-report-row ${selected === item.id ? "selected" : ""}`}
                  onClick={() => {
                    setSelected(item.id);
                    setVersionId("");
                  }}
                  key={item.id}
                >
                  <strong>{item.name}</strong>
                  <span>{item.status}</span>
                  <span>
                    {item.versions.length} {pt ? "versões" : "versions"}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p>{pt ? "Nenhum relatório gerado." : "No reports generated."}</p>
          )}
        </section>
        <section className="panel risk-panel">
          <h2>{pt ? "Versões e downloads" : "Versions and downloads"}</h2>
          {current ? (
            <>
              <p>
                {current.name} · {current.status}
              </p>
              {current.versions.map((version) => (
                <div className="risk-version" key={version.id}>
                  <button
                    type="button"
                    onClick={() => setVersionId(version.id)}
                  >
                    v{version.version} · {version.language} ·{" "}
                    {new Date(version.createdAt).toLocaleString()}
                  </button>
                  <div>
                    <a
                      href={`/api/reports/${current.id}/export?versionId=${version.id}&format=pdf`}
                    >
                      PDF
                    </a>
                    <a
                      href={`/api/reports/${current.id}/export?versionId=${version.id}&format=json`}
                    >
                      JSON
                    </a>
                  </div>
                </div>
              ))}
              <Button
                variant="outline"
                disabled={!current.assessmentId || busy}
                onClick={() => generate(true)}
              >
                {pt ? "Gerar nova versão" : "Generate new version"}
              </Button>
            </>
          ) : (
            <p>{pt ? "Selecione um relatório." : "Select a report."}</p>
          )}
        </section>
      </div>
      {current && (
        <section className="panel risk-panel">
          <h2>{pt ? "Visualização" : "Preview"}</h2>
          <pre>{preview}</pre>
        </section>
      )}
    </main>
  );
}
