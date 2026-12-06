"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

type Detail = {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  ruleId: string;
  severity: string;
  severityRationale: string;
  confidence: string;
  classification: string;
  impact: string;
  recommendation: string;
  assetName: string;
  assetCriticality: string;
  reviewState: string;
  status: string;
  assigneeId: string | null;
  occurrenceCount: number;
  firstObservedAt: string;
  lastObservedAt: string;
  resolvedAt: string | null;
  resolutionVerifiedAt: string | null;
  runId: string | null;
  origin: string;
  evidence: {
    id: string;
    toolId: string | null;
    toolVersion: string | null;
    createdAt: string;
    content: string;
    contentHash: string | null;
    integrity: string;
    limitations: string[];
  }[];
  missingEvidenceIds: string[];
  history: {
    id: string;
    event: string;
    actorId: string | null;
    fromValue: string | null;
    toValue: string | null;
    reason: string | null;
    createdAt: string;
  }[];
};
type Member = { userId: string; name: string; role: string };
export function FindingDetail({ id }: { id: string }) {
  const pt = useLocale() === "pt-BR";
  const [detail, setDetail] = useState<Detail | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [role, setRole] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    void refresh;
    let active = true;
    setLoading(true);
    Promise.all([
      fetch(`/api/findings/${id}`).then(async (r) => {
        const v = await r.json();
        if (!r.ok) throw new Error(v.error ?? "Request failed");
        return v;
      }),
      fetch("/api/organization/members").then((r) => r.json()),
      fetch("/api/organization").then((r) => r.json()),
    ])
      .then(([value, people, org]) => {
        if (!active) return;
        setDetail(value);
        setMembers(Array.isArray(people) ? people : []);
        setRole(org.role ?? "");
        setError("");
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
  }, [id, refresh]);
  async function change(value: Record<string, unknown>) {
    setError("");
    const response = await fetch(`/api/findings/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...value, reason }),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error ?? "Request failed");
      return;
    }
    setReason("");
    setRefresh((v) => v + 1);
  }
  const canWrite = role === "OWNER" || role === "ADMIN" || role === "ANALYST";
  return (
    <main className="risk-page">
      <header className="page-heading">
        <div>
          <Link className="small-link" href="/findings">
            ← {pt ? "Achados" : "Findings"}
          </Link>
          <span className="eyebrow">MAS 2.0 · FINDING DETAILS</span>
          <h1>
            {detail?.title ?? (pt ? "Detalhes do achado" : "Finding details")}
          </h1>
          <p>
            {detail?.assetName} · {detail?.origin}
          </p>
        </div>
      </header>
      {error && (
        <div className="engine-error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <div className="panel risk-panel">
          {pt ? "Carregando…" : "Loading…"}
        </div>
      ) : !detail ? (
        <div className="panel risk-panel">
          {pt ? "Achado não encontrado." : "Finding not found."}
        </div>
      ) : (
        <div className="risk-detail-grid">
          <section className="panel risk-panel">
            <h2>Overview</h2>
            <div className="risk-meta">
              <span
                className={`risk-severity risk-${detail.severity.toLowerCase()}`}
              >
                {detail.severity}
              </span>
              <span>
                {pt ? "Confiança" : "Confidence"}: {detail.confidence}
              </span>
              <span>{detail.classification}</span>
              <span>{detail.reviewState}</span>
              <span>{detail.status}</span>
            </div>
            <p>{detail.description}</p>
            <p>
              <strong>{pt ? "Ativo" : "Asset"}:</strong> {detail.assetName} ·{" "}
              {pt ? "criticidade" : "criticality"} {detail.assetCriticality}
            </p>
            <p>
              <strong>{pt ? "Ocorrências" : "Occurrences"}:</strong>{" "}
              {detail.occurrenceCount} ·{" "}
              {new Date(detail.firstObservedAt).toLocaleString()} —{" "}
              {new Date(detail.lastObservedAt).toLocaleString()}
            </p>
          </section>
          <section className="panel risk-panel">
            <h2>{pt ? "Detalhes técnicos" : "Technical Details"}</h2>
            <p>
              <strong>{pt ? "Categoria" : "Category"}:</strong>{" "}
              {detail.category}
            </p>
            <p>
              <strong>{pt ? "Regra" : "Rule"}:</strong> {detail.ruleId || "—"}
            </p>
            <p>
              <strong>{pt ? "Localização" : "Location"}:</strong>{" "}
              {detail.location || "—"}
            </p>
            <p>
              <strong>
                {pt ? "Justificativa da severidade" : "Severity rationale"}:
              </strong>{" "}
              {detail.severityRationale}
            </p>
            <p>
              <strong>{pt ? "Impacto potencial" : "Potential impact"}:</strong>{" "}
              {detail.impact || "—"}
            </p>
            <p>
              <strong>{pt ? "Execução" : "Run"}:</strong>{" "}
              {detail.runId ? (
                <Link href={`/assessments`}>{detail.runId}</Link>
              ) : (
                "—"
              )}
            </p>
          </section>
          <section className="panel risk-panel">
            <h2>{pt ? "Evidências" : "Evidence"}</h2>
            {detail.evidence.length ? (
              detail.evidence.map((item) => (
                <details key={item.id}>
                  <summary>
                    <Link href={`/evidence/${item.id}`}>
                      {item.toolId ?? "Record"} v{item.toolVersion ?? "—"}
                    </Link>{" "}
                    · {item.integrity} ·{" "}
                    {new Date(item.createdAt).toLocaleString()}
                  </summary>
                  <p>
                    SHA-256: <code>{item.contentHash ?? "—"}</code>
                  </p>
                  <pre>{item.content}</pre>
                  <small>{item.limitations.join(" · ")}</small>
                </details>
              ))
            ) : (
              <p>{pt ? "Sem evidências vinculadas." : "No linked evidence."}</p>
            )}
            {detail.missingEvidenceIds.length > 0 && (
              <p className="engine-error">
                {pt ? "Referências ausentes" : "Missing references"}:{" "}
                {detail.missingEvidenceIds.join(", ")}
              </p>
            )}
            <small>
              {pt
                ? "O hash detecta alterações no registro, mas não comprova a autenticidade da origem."
                : "The hash detects record changes but does not prove source authenticity."}
            </small>
          </section>
          <section className="panel risk-panel">
            <h2>{pt ? "Correção e revisão" : "Remediation and review"}</h2>
            <p>
              {detail.recommendation ||
                (pt ? "Revisão humana necessária." : "Human review required.")}
            </p>
            {canWrite && (
              <div className="risk-controls">
                <label>
                  {pt ? "Justificativa da mudança" : "Change reason"}
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={
                      pt
                        ? "Obrigatória para falso positivo, resolução e aceitação de risco"
                        : "Required for false positive, resolution and risk acceptance"
                    }
                  />
                </label>
                <label>
                  {pt ? "Revisão" : "Review"}
                  <select
                    value={detail.reviewState}
                    onChange={(e) => change({ reviewState: e.target.value })}
                  >
                    {[
                      "Pending Review",
                      "Confirmed",
                      "Inconclusive",
                      "False Positive",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {pt ? "Resolução" : "Resolution"}
                  <select
                    value={detail.status}
                    onChange={(e) => change({ status: e.target.value })}
                  >
                    {["Open", "In Progress", "Resolved", "Risk Accepted"]
                      .filter(
                        (v) =>
                          v !== "Risk Accepted" ||
                          role === "OWNER" ||
                          role === "ADMIN",
                      )
                      .map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                  </select>
                </label>
                <label>
                  {pt ? "Responsável" : "Assignee"}
                  <select
                    value={detail.assigneeId ?? ""}
                    onChange={(e) =>
                      change({ assigneeId: e.target.value || null })
                    }
                  >
                    <option value="">
                      {pt ? "Não atribuído" : "Unassigned"}
                    </option>
                    {members.map((m) => (
                      <option value={m.userId} key={m.userId}>
                        {m.name} · {m.role}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <small>
              {pt
                ? "Resolved é declaração operacional; não significa verificação técnica."
                : "Resolved is an operational declaration, not technical verification."}
            </small>
          </section>
          <section className="panel risk-panel risk-span">
            <h2>{pt ? "Histórico de atividade" : "Activity History"}</h2>
            {detail.history.length ? (
              <ol className="risk-history">
                {detail.history.map((item) => (
                  <li key={item.id}>
                    <time>{new Date(item.createdAt).toLocaleString()}</time>
                    <strong>{item.event}</strong>
                    <span>
                      {item.fromValue ?? "—"} → {item.toValue ?? "—"}
                    </span>
                    <p>{item.reason}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p>{pt ? "Sem eventos." : "No activity."}</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
