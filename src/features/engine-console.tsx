"use client";

import {
  Compass,
  FileText,
  IntersectThree,
  ShieldChevron,
} from "@phosphor-icons/react";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { AiProviderCenter } from "@/features/ai-provider-center";
import { OperationalHealth } from "@/features/operational-health";

type Agent = {
  id: string;
  name: string;
  responsibility: string;
  provider: string;
  model: string;
  instructionVersion: number;
  tools: string[];
  inheritDefault?: boolean;
  limits?: {
    maxOutputTokens?: number;
    timeoutMs?: number;
    maxCalls?: number;
    maxAttempts?: number;
    temperature?: number | null;
    budgetCents?: number | null;
  };
};
type Run = {
  id: string;
  objective: string;
  status: string;
  createdAt: string;
  planVersion: number;
  mode: string;
  scopeUrl: string | null;
};
type Detail = {
  run: Run;
  plans: {
    version: number;
    content: {
      objectives: string[];
      steps: {
        agent: string;
        purpose: string;
        capabilities: string[];
        justification: string;
      }[];
      limitations: string[];
      technical?: {
        scope: string;
        capabilities: string[];
        maxRequests: number;
        expectedResults: string[];
      };
    };
  }[];
  agentRuns: {
    id: string;
    agentId: string;
    status: string;
    provider: string;
    model: string;
    durationMs: number | null;
    output: unknown;
    error: string | null;
  }[];
  evidence: { id: string; source: string; content: string }[];
  events: { id: string; kind: string; createdAt: string; detail: unknown }[];
  usage: { inputTokens: number; outputTokens: number; durationMs: number }[];
  report: { id: string; content: string } | null;
  toolRuns: {
    id: string;
    toolId: string;
    status: string;
    durationMs: number | null;
    output: unknown;
    error: string | null;
  }[];
  authorization: {
    validUntil: string;
    requestsUsed: number;
    maxRequests: number;
    revokedAt: string | null;
  } | null;
};
type Asset = { id: string; name: string; identifier: string; type: string };
type Tool = {
  id: string;
  name: string;
  version: string;
  description: string;
  authorization: string;
  available: boolean;
  maxRequests: number;
};
const agentOrder = ["orchestrator", "security", "validation", "report"];
const agentIdentity = {
  orchestrator: { name: "ATLAS", role: "Orchestrator Agent", icon: Compass },
  security: { name: "ARES", role: "Security Agent", icon: ShieldChevron },
  validation: {
    name: "PHOBOS",
    role: "Validation Agent",
    icon: IntersectThree,
  },
  report: { name: "DEIMOS", role: "Report Agent", icon: FileText },
} as const;
function identity(id: string) {
  return agentIdentity[id as keyof typeof agentIdentity];
}
export function EngineConsole({
  view,
}: {
  view: "agents" | "assessments" | "settings";
}) {
  const pt = useLocale() === "pt-BR";
  const [agents, setAgents] = useState<Agent[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [role, setRole] = useState("");
  const [name, setName] = useState("");
  const [assetId, setAssetId] = useState("");
  const [objective, setObjective] = useState("");
  const [evidence, setEvidence] = useState("");
  const [mode, setMode] = useState<"evidence_only" | "technical">(
    "evidence_only",
  );
  const [scopeUrl, setScopeUrl] = useState("");
  const [capabilities, setCapabilities] = useState<string[]>([
    "web.http_metadata",
    "web.security_headers",
    "web.tls_inspection",
  ]);
  const [declaredAuthorization, setDeclaredAuthorization] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const [source, setSource] = useState<"synthetic" | "user_supplied">(
    "synthetic",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    void refresh;
    let active = true;
    Promise.all([
      fetch("/api/engine/settings").then((r) => r.json()),
      fetch("/api/engine/runs").then((r) => r.json()),
      fetch("/api/resources/assets").then((r) => r.json()),
      fetch("/api/organization").then((r) => r.json()),
      fetch("/api/security/tools").then((r) => r.json()),
    ])
      .then(([settings, runRows, assetRows, org, toolRows]) => {
        if (!active) return;
        setAgents(settings.agents ?? []);
        setRuns(Array.isArray(runRows) ? runRows : []);
        setSelected((current) =>
          Array.isArray(runRows) && runRows.length
            ? runRows.some((item: Run) => item.id === current)
              ? current
              : runRows[0].id
            : "",
        );
        setAssets(Array.isArray(assetRows) ? assetRows : []);
        setTools(Array.isArray(toolRows) ? toolRows : []);
        setRole(org.role ?? "");
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  useEffect(() => {
    void refresh;
    if (!selected) {
      setDetail(null);
      return;
    }
    let active = true;
    fetch(`/api/engine/runs/${selected}`)
      .then((r) => r.json())
      .then((value) => {
        if (active) setDetail(value.run ? value : null);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
    };
  }, [selected, refresh]);
  useEffect(() => {
    if (!selected) return;
    const stream = new EventSource(`/api/engine/runs/${selected}/events`);
    stream.addEventListener("update", () => setRefresh((v) => v + 1));
    stream.addEventListener("access-revoked", () => {
      stream.close();
      setError(pt ? "Acesso revogado" : "Access revoked");
    });
    return () => stream.close();
  }, [selected, pt]);
  async function call(path: string, method: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error ?? "Request failed");
      setRefresh((v) => v + 1);
      return value;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function create() {
    const value = await call("/api/engine/runs", "POST", {
      name,
      assetId,
      objective,
      mode,
      scopeUrl: mode === "technical" ? scopeUrl : undefined,
      requestedCapabilities: mode === "technical" ? capabilities : [],
      declaredAuthorization: mode === "technical" && declaredAuthorization,
      requestedMaxRequests: 2,
      evidence: mode === "technical" ? [] : [{ source, content: evidence }],
    });
    if (value?.run?.id) {
      setSelected(value.run.id);
      setName("");
      setObjective("");
      setEvidence("");
      setDeclaredAuthorization(false);
    }
  }
  async function configure(
    agentId: string,
    provider: string,
    model: string,
    inheritDefault: boolean,
    limits: NonNullable<Agent["limits"]>,
  ) {
    await call("/api/engine/settings", "PUT", {
      agentId,
      provider,
      model,
      inheritDefault,
      limits,
    });
  }
  const canApprove = role === "OWNER" || role === "ADMIN";
  const canCreate = role !== "VIEWER" && Boolean(role);
  const title =
    view === "agents"
      ? pt
        ? "Agentes de IA"
        : "AI Agents"
      : view === "settings"
        ? pt
          ? "Provedores de IA"
          : "AI Providers"
        : pt
          ? "Avaliações"
          : "Assessments";
  return (
    <div className="engine-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">MARS · EVIDENCE ENGINE</span>
          <h1>{title}</h1>
          <p>
            {pt
              ? "Análise de evidências e execução técnica autorizada com operações limitadas."
              : "Evidence analysis and authorized technical execution with bounded operations."}
          </p>
        </div>
        <button
          className="small-link"
          type="button"
          onClick={() => setRefresh((v) => v + 1)}
        >
          {pt ? "Atualizar" : "Refresh"}
        </button>
      </div>
      {error && (
        <div className="engine-error" role="alert">
          {error}
        </div>
      )}
      {view === "settings" ? (
        <div className="engine-grid">
          <OperationalHealth />
          <AiProviderCenter canManage={canApprove} />
          <section className="panel engine-card engine-settings-config">
            <h2>{pt ? "Configuração por agente" : "Agent configuration"}</h2>
            {agents.map((agent) => (
              <AgentConfig
                key={agent.id}
                agent={agent}
                disabled={!canApprove || busy}
                save={configure}
              />
            ))}
          </section>
        </div>
      ) : null}
      {view === "agents" ? (
        <>
          <div className="engine-agent-grid">
            {agents.map((agent) => {
              const persona = identity(agent.id);
              const AgentIcon = persona?.icon;
              const last = detail?.agentRuns
                .filter((item) => item.agentId === agent.id)
                .at(-1);
              return (
                <div
                  className={`panel engine-agent agent-${agent.id}`}
                  key={agent.id}
                >
                  <div className="engine-agent-icon">
                    {AgentIcon ? (
                      <AgentIcon size={23} weight="duotone" />
                    ) : (
                      agentOrder.indexOf(agent.id) + 1
                    )}
                  </div>
                  <h2>{persona?.name ?? agent.name}</h2>
                  <span className="agent-role">
                    {persona?.role ?? agent.name}
                  </span>
                  <p>{agent.responsibility}</p>
                  <div className="engine-meta">
                    <span>
                      {agent.provider} · {agent.model}
                    </span>
                    <span>{last?.status ?? (pt ? "Aguardando" : "Idle")}</span>
                  </div>
                  <small>
                    v{agent.instructionVersion} ·{" "}
                    {agent.id === "security"
                      ? tools
                          .filter((tool) => tool.available)
                          .map((tool) => tool.id)
                          .join(", ")
                      : `${agent.tools.length} tools`}
                  </small>
                </div>
              );
            })}
          </div>
          <div className="panel engine-flow">
            <h2>{pt ? "Fluxo de execução" : "Execution flow"}</h2>
            <svg
              viewBox="0 0 400 20"
              width="100%"
              height="20"
              aria-hidden="true"
            >
              <path
                d="M10 10 H390 M390 10 l-8 -5 M390 10 l-8 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
            <div>
              {agentOrder.map((id, index) => (
                <span key={id}>
                  {index > 0 && <b>→</b>}
                  {identity(id)?.name ?? id}
                </span>
              ))}
            </div>
            <p>
              {pt
                ? "O plano exige aprovação humana antes de Security, Validation e Report."
                : "Human approval is required before Security, Validation and Report."}
            </p>
          </div>
        </>
      ) : null}
      {view === "assessments" && (
        <section className="panel engine-card">
          <h2>{pt ? "Nova avaliação" : "New assessment"}</h2>
          <div className="engine-form">
            <label>
              {pt ? "Tipo" : "Type"}
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="evidence_only">
                  {pt ? "Somente evidências" : "Evidence only"}
                </option>
                <option value="technical">
                  {pt ? "Execução técnica" : "Technical execution"}
                </option>
              </select>
            </label>
            <label>
              {pt ? "Nome" : "Name"}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={200}
              />
            </label>
            <label>
              {pt ? "Ativo de referência" : "Reference asset"}
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
              >
                <option value="">
                  {pt ? "Selecione um ativo" : "Select an asset"}
                </option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="wide">
              {pt ? "Objetivo" : "Objective"}
              <textarea
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                maxLength={1000}
              />
            </label>
            {mode === "technical" && (
              <>
                <label className="wide">
                  {pt
                    ? "Escopo exato (URL do ativo)"
                    : "Exact scope (asset URL)"}
                  <input
                    value={scopeUrl}
                    onChange={(e) => setScopeUrl(e.target.value)}
                    placeholder={
                      assets.find((asset) => asset.id === assetId)
                        ?.identifier ?? "https://localhost:8443/"
                    }
                  />
                </label>
                <div className="wide engine-capabilities">
                  <strong>{pt ? "Capacidades" : "Capabilities"}</strong>
                  {tools.map((tool) => (
                    <label
                      className="engine-check-option"
                      key={tool.id}
                      style={{ display: "flex", alignItems: "center", gap: 10 }}
                    >
                      <input
                        type="checkbox"
                        style={{
                          width: 16,
                          height: 16,
                          padding: 0,
                          flex: "none",
                        }}
                        checked={capabilities.includes(tool.id)}
                        disabled={
                          !tool.available || tool.id === "web.http_metadata"
                        }
                        onChange={(e) =>
                          setCapabilities((old) =>
                            e.target.checked
                              ? [...old, tool.id]
                              : old.filter((id) => id !== tool.id),
                          )
                        }
                      />{" "}
                      {tool.name} ·{" "}
                      {tool.available
                        ? pt
                          ? "disponível"
                          : "available"
                        : pt
                          ? "indisponível"
                          : "unavailable"}
                    </label>
                  ))}
                </div>
                <label
                  className="wide engine-check-option"
                  style={{ display: "flex", alignItems: "center", gap: 10 }}
                >
                  <input
                    type="checkbox"
                    style={{ width: 16, height: 16, padding: 0, flex: "none" }}
                    checked={declaredAuthorization}
                    onChange={(e) => setDeclaredAuthorization(e.target.checked)}
                  />{" "}
                  {pt
                    ? "Declaro possuir autorização legítima para avaliar este ativo e escopo."
                    : "I declare legitimate authorization to assess this asset and scope."}
                </label>
              </>
            )}
            {mode === "evidence_only" && (
              <>
                <label>
                  {pt ? "Origem da evidência" : "Evidence source"}
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value as typeof source)}
                  >
                    <option value="synthetic">
                      {pt ? "Sintética" : "Synthetic"}
                    </option>
                    <option value="user_supplied">
                      {pt ? "Fornecida pelo usuário" : "User supplied"}
                    </option>
                  </select>
                </label>
                <label className="wide">
                  {pt ? "Evidência" : "Evidence"}
                  <textarea
                    value={evidence}
                    onChange={(e) => setEvidence(e.target.value)}
                    maxLength={10000}
                    placeholder={
                      pt
                        ? "Cole uma observação sintética ou fornecida explicitamente."
                        : "Paste synthetic or explicitly supplied evidence."
                    }
                  />
                </label>
              </>
            )}
          </div>
          <button
            className="primary-btn"
            type="button"
            disabled={
              !canCreate ||
              busy ||
              !name ||
              !assetId ||
              objective.length < 10 ||
              (mode === "evidence_only"
                ? !evidence
                : !scopeUrl || !declaredAuthorization)
            }
            onClick={create}
          >
            {pt ? "Criar avaliação" : "Create assessment"}
          </button>
        </section>
      )}
      {view !== "settings" && (
        <div className="engine-grid">
          <section className="panel engine-card">
            <h2>{pt ? "Execuções recentes" : "Recent runs"}</h2>
            {runs.length === 0 ? (
              <p>{pt ? "Nenhuma execução cadastrada." : "No runs yet."}</p>
            ) : (
              <div className="engine-run-list">
                {runs.map((run) => (
                  <button
                    className={selected === run.id ? "selected" : ""}
                    type="button"
                    key={run.id}
                    onClick={() => setSelected(run.id)}
                  >
                    <strong>{run.objective}</strong>
                    <span>
                      {run.status} · {new Date(run.createdAt).toLocaleString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
          <section className="panel engine-card">
            <h2>{pt ? "Detalhes e aprovações" : "Details and approvals"}</h2>
            {!detail ? (
              <p>{pt ? "Selecione uma execução." : "Select a run."}</p>
            ) : (
              <>
                <p>
                  <strong>{detail.run.status}</strong> · {detail.run.objective}
                  {detail.run.mode === "technical" && (
                    <>
                      {" "}
                      · {pt ? "técnica" : "technical"} · {detail.run.scopeUrl}
                    </>
                  )}
                </p>
                <div className="engine-actions">
                  {detail.run.status === "DRAFT" && canCreate && (
                    <label>
                      <input
                        type="checkbox"
                        checked={aiConsent}
                        onChange={(event) => setAiConsent(event.target.checked)}
                      />{" "}
                      {pt
                        ? "Se esta avaliação usar IA externa, autorizo o envio das categorias permitidas pela organização e reconheço possível cobrança."
                        : "If this assessment uses external AI, I authorize transmission of the organization-approved data categories and acknowledge possible charges."}
                    </label>
                  )}
                  {detail.run.status === "DRAFT" && canCreate && (
                    <button
                      className="primary-btn"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        call(`/api/engine/runs/${selected}/action`, "POST", {
                          action: "plan",
                          confirmExternalAiDataAndCharges: aiConsent,
                        })
                      }
                    >
                      {pt ? "Solicitar plano" : "Request plan"}
                    </button>
                  )}
                  {detail.run.mode === "technical" &&
                    detail.authorization &&
                    !detail.authorization.revokedAt &&
                    canApprove && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          call(`/api/engine/runs/${selected}/action`, "POST", {
                            action: "revoke",
                          })
                        }
                      >
                        {pt ? "Revogar autorização" : "Revoke authorization"}
                      </button>
                    )}
                  {detail.run.status === "AWAITING_APPROVAL" && canApprove && (
                    <>
                      <button
                        className="primary-btn"
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          call(`/api/engine/runs/${selected}/action`, "POST", {
                            action: "approve",
                          })
                        }
                      >
                        {pt ? "Aprovar versão" : "Approve version"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          call(`/api/engine/runs/${selected}/action`, "POST", {
                            action: "reject",
                          })
                        }
                      >
                        {pt ? "Rejeitar" : "Reject"}
                      </button>
                    </>
                  )}
                  {!["COMPLETED", "FAILED", "CANCELLED", "REJECTED"].includes(
                    detail.run.status,
                  ) &&
                    canCreate && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          call(`/api/engine/runs/${selected}/action`, "POST", {
                            action: "cancel",
                          })
                        }
                      >
                        {pt ? "Cancelar" : "Cancel"}
                      </button>
                    )}
                </div>
                {detail.plans[0] && (
                  <div className="engine-plan">
                    <h3>
                      {pt ? "Plano" : "Plan"} v{detail.plans[0].version}
                    </h3>
                    {detail.plans[0].content.steps.map((step) => (
                      <p key={step.agent}>
                        <strong>{step.agent}</strong> · {step.purpose}
                        <br />
                        <small>{step.justification}</small>
                      </p>
                    ))}
                    <small>
                      {detail.plans[0].content.limitations.join(" · ")}
                    </small>
                    {detail.plans[0].content.technical && (
                      <p>
                        <strong>
                          {pt ? "Escopo técnico" : "Technical scope"}
                        </strong>{" "}
                        · {detail.plans[0].content.technical.scope}
                        <br />
                        {detail.plans[0].content.technical.capabilities.join(
                          ", ",
                        )}{" "}
                        · {detail.plans[0].content.technical.maxRequests}{" "}
                        {pt ? "requisições máximas" : "maximum requests"}
                      </p>
                    )}
                  </div>
                )}
                <div className="engine-stats">
                  <span>
                    {detail.agentRuns.length} {pt ? "etapas" : "stages"}
                  </span>
                  <span>
                    {detail.usage.reduce(
                      (n, u) => n + u.inputTokens + u.outputTokens,
                      0,
                    )}{" "}
                    tokens
                  </span>
                  <span>
                    {detail.usage.reduce((n, u) => n + u.durationMs, 0)} ms
                  </span>
                </div>
                {detail.agentRuns.map((item) => (
                  <details key={item.id} open>
                    <summary>
                      {item.agentId} ·{" "}
                      {item.provider === "mock" ? "Mock" : item.provider} ·{" "}
                      {item.model} · {item.status} · {item.durationMs ?? 0} ms
                    </summary>
                    <AgentOutput
                      output={item.output}
                      error={item.error}
                      pt={pt}
                    />
                    <details>
                      <summary>JSON</summary>
                      <pre>
                        {JSON.stringify(item.output ?? item.error, null, 2)}
                      </pre>
                    </details>
                  </details>
                ))}
                {detail.toolRuns?.map((item) => (
                  <details key={item.id}>
                    <summary>
                      {item.toolId} · {item.status} · {item.durationMs ?? 0} ms
                    </summary>
                    <p>
                      {item.error ??
                        (pt
                          ? "Operação registrada com evidência estruturada."
                          : "Operation recorded with structured evidence.")}
                    </p>
                    <details>
                      <summary>JSON</summary>
                      <pre>
                        {JSON.stringify(item.output ?? item.error, null, 2)}
                      </pre>
                    </details>
                  </details>
                ))}
                {detail.evidence
                  .filter(
                    (item) =>
                      item.source === "technical" &&
                      detail.run.mode === "technical",
                  )
                  .map((item) => (
                    <details key={item.id}>
                      <summary>
                        {pt ? "Evidência técnica" : "Technical evidence"} ·{" "}
                        {item.id}
                      </summary>
                      <p>
                        {pt
                          ? "Registro técnico vinculado à execução"
                          : "Technical record linked to this run"}
                      </p>
                      <details>
                        <summary>JSON</summary>
                        <pre>{item.content}</pre>
                      </details>
                    </details>
                  ))}
                {detail.report && (
                  <details open>
                    <summary>
                      {pt ? "Relatório gerado" : "Generated report"}
                    </summary>
                    <pre>{detail.report.content}</pre>
                  </details>
                )}
                <h3>{pt ? "Atividade" : "Activity"}</h3>
                <div className="engine-events">
                  {detail.events.map((event) => (
                    <p key={event.id}>
                      <time>{new Date(event.createdAt).toLocaleString()}</time>{" "}
                      {event.kind}
                    </p>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
function AgentOutput({
  output,
  error,
  pt,
}: {
  output: unknown;
  error: string | null;
  pt: boolean;
}) {
  if (error) return <p>{error}</p>;
  if (!output || typeof output !== "object")
    return <p>{pt ? "Sem resultado" : "No result"}</p>;
  const value = output as Record<string, unknown>;
  return (
    <div className="engine-plan">
      {typeof value.summary === "string" && <p>{value.summary}</p>}
      {Array.isArray(value.observations) && (
        <>
          <h4>{pt ? "Observações" : "Observations"}</h4>
          <ul>
            {value.observations.map((item) => (
              <li key={String(item.statement ?? "")}>
                {String(item.statement ?? "")}
              </li>
            ))}
          </ul>
        </>
      )}
      {Array.isArray(value.results) && (
        <>
          <h4>{pt ? "Validação" : "Validation"}</h4>
          <ul>
            {value.results.map((item) => (
              <li key={String(item.statement ?? "")}>
                {String(item.statement ?? "")} ·{" "}
                {String(item.classification ?? "")}
              </li>
            ))}
          </ul>
        </>
      )}
      {Array.isArray(value.recommendations) && (
        <>
          <h4>{pt ? "Recomendações" : "Recommendations"}</h4>
          <ul>
            {value.recommendations.map((item) => (
              <li key={String(item)}>{String(item)}</li>
            ))}
          </ul>
        </>
      )}
      {Array.isArray(value.limitations) && (
        <p>{value.limitations.join(" · ")}</p>
      )}
      {Array.isArray(value.steps) && (
        <p>
          {value.steps.length} {pt ? "etapas planejadas" : "planned stages"}
        </p>
      )}
    </div>
  );
}
function AgentConfig({
  agent,
  disabled,
  save,
}: {
  agent: Agent;
  disabled: boolean;
  save: (
    id: string,
    provider: string,
    model: string,
    inheritDefault: boolean,
    limits: NonNullable<Agent["limits"]>,
  ) => Promise<void>;
}) {
  const [provider, setProvider] = useState(agent.provider);
  const [model, setModel] = useState(agent.model);
  const [inherit, setInherit] = useState(agent.inheritDefault ?? false);
  const [tokens, setTokens] = useState(agent.limits?.maxOutputTokens ?? 1000);
  const [timeout, setTimeoutValue] = useState(agent.limits?.timeoutMs ?? 20000);
  const [calls, setCalls] = useState(agent.limits?.maxCalls ?? 1);
  const [attempts, setAttempts] = useState(agent.limits?.maxAttempts ?? 1);
  const [temperature, setTemperature] = useState<number | null>(
    agent.limits?.temperature ?? null,
  );
  const [budget, setBudget] = useState<number | null>(
    agent.limits?.budgetCents ?? null,
  );
  useEffect(() => {
    setProvider(agent.provider);
    setModel(agent.model);
    setInherit(agent.inheritDefault ?? false);
    setTokens(agent.limits?.maxOutputTokens ?? 1000);
    setTimeoutValue(agent.limits?.timeoutMs ?? 20000);
    setCalls(agent.limits?.maxCalls ?? 1);
    setAttempts(agent.limits?.maxAttempts ?? 1);
    setTemperature(agent.limits?.temperature ?? null);
    setBudget(agent.limits?.budgetCents ?? null);
  }, [agent.provider, agent.model, agent.inheritDefault, agent.limits]);
  return (
    <div className="engine-setting">
      <strong>
        {identity(agent.id)?.name ?? agent.name} ·{" "}
        {identity(agent.id)?.role ?? agent.name}
      </strong>
      <label>
        <input
          type="checkbox"
          checked={inherit}
          disabled={disabled}
          onChange={(e) => setInherit(e.target.checked)}
        />{" "}
        Inherit organization default
      </label>
      <select
        aria-label={`${agent.name} provider`}
        value={provider}
        disabled={disabled || inherit}
        onChange={(e) => {
          setProvider(e.target.value);
          setModel(e.target.value === "mock" ? "mock-v1" : "");
        }}
      >
        <option value="mock">Mock</option>
        <option value="openai">OpenAI</option>
        <option value="google">Google Gemini</option>
        <option value="xai">xAI / Grok</option>
        <option value="anthropic">Anthropic / Claude</option>
      </select>
      <input
        aria-label={`${agent.name} model`}
        value={model}
        disabled={disabled || inherit || provider === "mock"}
        onChange={(e) => setModel(e.target.value)}
        maxLength={100}
      />
      <label>
        Output tokens{" "}
        <input
          type="number"
          min="1"
          max="1000"
          value={tokens}
          disabled={disabled}
          onChange={(e) => setTokens(Number(e.target.value))}
        />
      </label>
      <label>
        Timeout (ms){" "}
        <input
          type="number"
          min="1000"
          max="60000"
          value={timeout}
          disabled={disabled}
          onChange={(e) => setTimeoutValue(Number(e.target.value))}
        />
      </label>
      <label>
        Calls{" "}
        <input
          type="number"
          min="1"
          max="4"
          value={calls}
          disabled={disabled}
          onChange={(e) => setCalls(Number(e.target.value))}
        />
      </label>
      <label>
        Attempts{" "}
        <input
          type="number"
          min="1"
          max="3"
          value={attempts}
          disabled={disabled}
          onChange={(e) => setAttempts(Number(e.target.value))}
        />
      </label>
      <label>
        Temperature{" "}
        <input
          type="number"
          min="0"
          max="2"
          step="0.1"
          value={temperature ?? ""}
          disabled={disabled || provider === "mock"}
          onChange={(e) =>
            setTemperature(e.target.value ? Number(e.target.value) : null)
          }
        />
      </label>
      <label>
        Budget (cents, advisory){" "}
        <input
          type="number"
          min="0"
          max="1000000"
          value={budget ?? ""}
          disabled={disabled}
          onChange={(e) =>
            setBudget(e.target.value ? Number(e.target.value) : null)
          }
        />
      </label>
      <button
        type="button"
        disabled={disabled || !model}
        onClick={() =>
          save(agent.id, provider, model, inherit, {
            maxOutputTokens: tokens,
            timeoutMs: timeout,
            maxCalls: calls,
            maxAttempts: attempts,
            temperature,
            budgetCents: budget,
          })
        }
      >
        Save
      </button>
    </div>
  );
}
