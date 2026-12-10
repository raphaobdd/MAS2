"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Kind = "assessments" | "findings" | "reports" | "connectors";
type Row = Record<string, unknown> & { id: string };
const fieldMap: Record<
  Kind,
  { name: string; options?: string[]; required?: boolean; type?: string }[]
> = {
  assessments: [
    { name: "name", required: true },
    { name: "assetId", required: true },
  ],
  findings: [
    { name: "title", required: true },
    { name: "assetId", required: true },
    { name: "severity", options: ["Critical", "High", "Medium", "Low"] },
    { name: "evidence" },
  ],
  reports: [
    { name: "name", required: true },
    { name: "type", options: ["Executive", "Technical"] },
  ],
  connectors: [
    { name: "name", required: true },
    { name: "baseUrl", required: true, type: "url" },
  ],
};
const columns: Record<Kind, string[]> = {
  assessments: ["name", "assetId", "status", "progress"],
  findings: [
    "title",
    "assetId",
    "severity",
    "classification",
    "reviewState",
    "status",
  ],
  reports: ["name", "type", "status", "content"],
  connectors: ["name", "baseUrl", "status"],
};
const labels = {
  en: {
    assessments: "Assessments",
    findings: "Findings",
    reports: "Reports",
    connectors: "Connectors",
    name: "Name",
    assetId: "Asset",
    title: "Finding",
    severity: "Severity",
    classification: "Classification",
    reviewState: "Review",
    evidence: "Evidence",
    type: "Type",
    baseUrl: "HTTPS URL",
    status: "Status",
    progress: "Progress",
    content: "Content",
  },
  pt: {
    assessments: "Avaliações",
    findings: "Achados",
    reports: "Relatórios",
    connectors: "Conectores",
    name: "Nome",
    assetId: "Ativo",
    title: "Achado",
    severity: "Severidade",
    classification: "Classificação",
    reviewState: "Revisão",
    evidence: "Evidência",
    type: "Tipo",
    baseUrl: "URL HTTPS",
    status: "Status",
    progress: "Progresso",
    content: "Conteúdo",
  },
};

export function OperationalPage({ kind }: { kind: Kind }) {
  const pt = useLocale() === "pt-BR";
  const t = pt ? labels.pt : labels.en;
  const [rows, setRows] = useState<Row[]>([]);
  const [assets, setAssets] = useState<Row[]>([]);
  const [securityTools, setSecurityTools] = useState<
    {
      id: string;
      name: string;
      version: string;
      available: boolean;
      authorization: string;
      description: string;
      category: string;
      capability: string;
      operationalState: string;
      softwareAvailable: boolean;
      isolationVerified: boolean | null;
      runtimeVersion: string | null;
      requirements: string[];
      limitations: string;
      lastExecution: {
        status: string;
        finishedAt: string | null;
        createdAt: string;
      } | null;
      diagnosis: string;
    }[]
  >([]);
  const [toolDiagnostics, setToolDiagnostics] = useState<
    Record<string, string>
  >({});
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const canCreate =
    role === "OWNER" ||
    (role === "ADMIN" && kind !== "findings") ||
    (role === "ANALYST" && kind !== "connectors");
  const canUpdate =
    role === "OWNER" ||
    (role === "ADMIN" && kind === "assessments") ||
    (role === "ANALYST" && kind === "findings");
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch(`/api/resources/${kind}?refresh=${refresh}`).then((response) =>
        response.json(),
      ),
      fetch("/api/resources/assets").then((response) => response.json()),
      fetch("/api/organization").then((response) => response.json()),
      kind === "connectors"
        ? fetch("/api/security/tools").then((response) => response.json())
        : Promise.resolve([]),
    ])
      .then(([items, targets, org, tools]) => {
        if (!active) return;
        if (!Array.isArray(items))
          throw new Error(items.error ?? "Request failed");
        setRows(items);
        setAssets(Array.isArray(targets) ? targets : []);
        setRole(org.role ?? "");
        setSecurityTools(Array.isArray(tools) ? tools : []);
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
  }, [kind, refresh]);

  async function create(form: FormData) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/resources/${kind}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Request failed");
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  async function changeStatus(row: Row, status: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/resources/${kind}/${row.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Request failed");
      setRows((current) =>
        current.map((item) => (item.id === row.id ? result : item)),
      );
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  async function generateReport(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "report", reportId: id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Request failed");
      setError(
        pt
          ? "Relatório na fila. O worker gera apenas um resumo determinístico nesta etapa."
          : "Report queued. The worker generates a deterministic summary in this stage.",
      );
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">LIVE DATA</span>
          <h1>{t[kind]}</h1>
          <p>
            {kind === "assessments"
              ? pt
                ? "Registros de avaliações planejadas; nenhuma varredura é executada."
                : "Planned assessment records; no scans are executed."
              : kind === "findings"
                ? pt
                  ? "Observações técnicas e achados registrados, sujeitos à revisão humana."
                  : "Technical observations and recorded findings, subject to human review."
                : kind === "connectors"
                  ? pt
                    ? "Configurações armazenadas. Operações externas desativadas."
                    : "Stored configurations. External operations are disabled."
                  : pt
                    ? "Relatórios dos registros da organização."
                    : "Reports from organization records."}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setRefresh((value) => value + 1)}
        >
          {pt ? "Atualizar" : "Refresh"}
        </Button>
      </div>
      {kind === "connectors" && (
        <section className="panel setting-panel" style={{ marginBottom: 18 }}>
          <h2>{pt ? "Ferramentas de segurança" : "Security tools"}</h2>
          <div className="engine-run-list">
            {securityTools.map((tool) => (
              <div key={tool.id}>
                <strong>
                  {tool.name} · {tool.id} · v{tool.version}
                </strong>
                <p>{tool.description}</p>
                {tool.id === "web.passive_analysis" && (
                  <p>
                    Runtime:{" "}
                    {tool.softwareAvailable
                      ? `ZAP ${tool.runtimeVersion ?? "detected"}`
                      : "not detected"}{" "}
                    · {pt ? "Isolamento" : "Isolation"}:{" "}
                    {tool.isolationVerified
                      ? pt
                        ? "verificado"
                        : "verified"
                      : pt
                        ? "indisponível"
                        : "unavailable"}
                  </p>
                )}
                <p>
                  {pt ? "Categoria" : "Category"}: {tool.category} ·{" "}
                  {pt ? "Capacidade" : "Capability"}: {tool.capability} ·{" "}
                  {pt ? "Estado" : "State"}: {tool.operationalState}
                </p>
                <p>
                  {pt ? "Requisitos" : "Requirements"}:{" "}
                  {tool.requirements.join("; ")}
                </p>
                <p>
                  {pt ? "Limitações" : "Limitations"}: {tool.limitations}
                </p>
                <p>
                  {pt ? "Última execução" : "Last execution"}:{" "}
                  {tool.lastExecution
                    ? `${tool.lastExecution.status} · ${new Date(tool.lastExecution.finishedAt ?? tool.lastExecution.createdAt).toLocaleString()}`
                    : pt
                      ? "nenhuma"
                      : "none"}
                </p>
                <p>
                  {pt ? "Diagnóstico" : "Diagnosis"}:{" "}
                  {toolDiagnostics[tool.id] ?? tool.diagnosis}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={async () => {
                    const response = await fetch(
                      "/api/security/tools/diagnose",
                      {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ id: tool.id }),
                      },
                    );
                    const result = await response.json();
                    setToolDiagnostics((current) => ({
                      ...current,
                      [tool.id]: result.detail ?? result.error,
                    }));
                  }}
                >
                  {pt ? "Diagnosticar" : "Diagnose"}
                </Button>
                <small>
                  {tool.available
                    ? pt
                      ? "Disponível para execução autorizada"
                      : "Available for authorized execution"
                    : pt
                      ? "Indisponível: runtime isolado ausente"
                      : "Unavailable: isolated runtime absent"}{" "}
                  · {tool.authorization}
                </small>
              </div>
            ))}
          </div>
        </section>
      )}
      {canCreate && (
        <div className="panel setting-panel" style={{ marginBottom: 18 }}>
          <h2>{pt ? "Adicionar registro" : "Add record"}</h2>
          <form
            action={create}
            className="operational-form operational-form-row"
          >
            {fieldMap[kind].map((field) => (
              <label htmlFor={`field-${field.name}`} key={field.name}>
                {t[field.name as keyof typeof t]}
                {field.name === "assetId" ? (
                  <select id={`field-${field.name}`} name="assetId" required>
                    {assets.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {String(asset.name)}
                      </option>
                    ))}
                  </select>
                ) : field.options ? (
                  <select id={`field-${field.name}`} name={field.name}>
                    {field.options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`field-${field.name}`}
                    name={field.name}
                    type={field.type ?? "text"}
                    required={field.required}
                    maxLength={field.name === "evidence" ? 10000 : 2048}
                  />
                )}
              </label>
            ))}
            <Button
              type="submit"
              disabled={
                busy ||
                ((kind === "assessments" || kind === "findings") &&
                  assets.length === 0)
              }
            >
              {pt ? "Salvar" : "Save"}
            </Button>
          </form>
          {kind === "connectors" && (
            <p>
              {pt
                ? "Nenhuma sincronização ou chamada externa será executada."
                : "No sync or external request will run."}
            </p>
          )}
        </div>
      )}
      {error && <output className="form-error">{error}</output>}
      <div className="panel">
        <div className="panel-head">
          <h2>{pt ? "Registros" : "Records"}</h2>
          <span className="badge">{rows.length}</span>
        </div>
        {loading ? (
          <div className="empty-state">{pt ? "Carregando…" : "Loading…"}</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {columns[kind].map((column) => (
                    <th key={column}>{t[column as keyof typeof t]}</th>
                  ))}
                  <th>{pt ? "Ação" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    {columns[kind].map((column) => (
                      <td key={column}>
                        {column === "content" && row.content ? (
                          <details>
                            <summary>{pt ? "Abrir" : "View"}</summary>
                            <pre
                              style={{ whiteSpace: "pre-wrap", maxWidth: 520 }}
                            >
                              {String(row.content)}
                            </pre>
                          </details>
                        ) : column === "assetId" ? (
                          String(
                            assets.find((asset) => asset.id === row[column])
                              ?.name ?? row[column],
                          )
                        ) : (
                          String(row[column] ?? "—").slice(0, 300)
                        )}
                      </td>
                    ))}
                    <td>
                      {kind === "reports" && canCreate ? (
                        <Button
                          variant="ghost"
                          type="button"
                          disabled={busy}
                          onClick={() => generateReport(row.id)}
                        >
                          {pt ? "Gerar" : "Generate"}
                        </Button>
                      ) : kind === "connectors" ? (
                        <span className="badge">
                          {pt ? "Desativado" : "Disabled"}
                        </span>
                      ) : canUpdate ? (
                        <select
                          aria-label={pt ? "Alterar status" : "Change status"}
                          value={String(row.status)}
                          disabled={busy}
                          onChange={(event) =>
                            changeStatus(row, event.target.value)
                          }
                        >
                          {(kind === "assessments"
                            ? ["Planned", "In review", "Completed"]
                            : ["Open", "In review", "Resolved"]
                          ).map((status) => (
                            <option key={status}>{status}</option>
                          ))}
                        </select>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <div className="empty-state">
                {pt ? "Nenhum registro ainda." : "No records yet."}
              </div>
            )}
          </div>
        )}
      </div>
      {kind === "assessments" && assets.length === 0 && (
        <p>
          <Link className="small-link" href="/assets">
            {pt
              ? "Cadastre um ativo antes da avaliação."
              : "Register an asset before an assessment."}
          </Link>
        </p>
      )}
    </>
  );
}
