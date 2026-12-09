"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { OperationalHealth } from "@/features/operational-health";

type Agent = {
  id: string;
  name: string;
  responsibility: string;
  provider: string;
  model: string;
  instructionVersion: number;
  tools: string[];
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
  const [openaiConfigured, setOpenaiConfigured] = useState(false);
  const [externalEnabled, setExternalEnabled] = useState(false);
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
        setOpenaiConfigured(Boolean(settings.openaiConfigured));
        setExternalEnabled(Boolean(settings.externalEnabled));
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
  async function configure(agentId: string, provider: string, model: string) {
    await call("/api/engine/settings", "PUT", { agentId, provider, model });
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
          <span className="eyebrow">MAS 2.0 · EVIDENCE ENGINE</span>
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
          <section className="panel engine-card">
            <h2>{pt ? "Estado dos provedores" : "Provider status"}</h2>
            <p>Mock: {pt ? "disponível" : "available"}</p>
            <p>
              OpenAI:{" "}
              {openaiConfigured
                ? pt
                  ? "configurado"
                  : "configured"
                : pt
                  ? "não configurado"
                  : "not configured"}{" "}
              ·{" "}
              {externalEnabled
                ? pt
                  ? "execução liberada"
                  : "execution enabled"
                : pt
                  ? "execução desativada"
                  : "execution disabled"}
            </p>
            <p>
              {pt
                ? "Chaves permanecem no servidor. Nenhum valor é enviado ao navegador."
                : "Keys stay on the server; values are never sent to the browser."}
            </p>
          </section>
          <section className="panel engine-card engine-settings-config">
            <h2>{pt ? "Configuração por agente" : "Agent configuration"}</h2>
            {agents.map((agent) => (
              <AgentConfig
                key={agent.id}
                agent={agent}
                disabled={!canApprove || busy}
                openaiAllowed={openaiConfigured && externalEnabled}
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
              const last = detail?.agentRuns
                .filter((item) => item.agentId === agent.id)
                .at(-1);
              return (
                <div className="panel engine-agent" key={agent.id}>
                  <div className="engine-agent-icon">
                    {agentOrder.indexOf(agent.id) + 1}
                  </div>
                  <h2>{agent.name}</h2>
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
            <div>
              {agentOrder.map((id, index) => (
                <span key={id}>
                  {index > 0 && <b>→</b>}
                  {id}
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
                    <button
                      className="primary-btn"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        call(`/api/engine/runs/${selected}/action`, "POST", {
                          action: "plan",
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
                  <details key={item.id}>
                    <summary>
                      {item.agentId} · {item.status} · {item.durationMs ?? 0} ms
                    </summary>
                    <pre>
                      {JSON.stringify(item.output ?? item.error, null, 2)}
                    </pre>
                  </details>
                ))}
                {detail.toolRuns?.map((item) => (
                  <details key={item.id}>
                    <summary>
                      {item.toolId} · {item.status} · {item.durationMs ?? 0} ms
                    </summary>
                    <pre>
                      {JSON.stringify(item.output ?? item.error, null, 2)}
                    </pre>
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
                      <pre>{item.content}</pre>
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
function AgentConfig({
  agent,
  disabled,
  openaiAllowed,
  save,
}: {
  agent: Agent;
  disabled: boolean;
  openaiAllowed: boolean;
  save: (id: string, provider: string, model: string) => Promise<void>;
}) {
  const [provider, setProvider] = useState(agent.provider);
  const [model, setModel] = useState(agent.model);
  useEffect(() => {
    setProvider(agent.provider);
    setModel(agent.model);
  }, [agent.provider, agent.model]);
  return (
    <div className="engine-setting">
      <strong>{agent.name}</strong>
      <select
        aria-label={`${agent.name} provider`}
        value={provider}
        disabled={disabled}
        onChange={(e) => {
          setProvider(e.target.value);
          setModel(e.target.value === "mock" ? "mock-v1" : "gpt-5-mini");
        }}
      >
        <option value="mock">Mock</option>
        <option value="openai" disabled={!openaiAllowed}>
          OpenAI
        </option>
      </select>
      <input
        aria-label={`${agent.name} model`}
        value={model}
        disabled={disabled || provider === "mock"}
        onChange={(e) => setModel(e.target.value)}
        maxLength={100}
      />
      <button
        type="button"
        disabled={disabled || (provider === "openai" && !openaiAllowed)}
        onClick={() => save(agent.id, provider, model)}
      >
        Save
      </button>
    </div>
  );
}
