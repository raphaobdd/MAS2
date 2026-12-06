"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Evidence = {
  id: string;
  runId: string;
  assessmentId: string | null;
  toolId: string | null;
  toolVersion: string | null;
  target: string | null;
  createdAt: string;
  provenance: string;
  content: string;
  contentHash: string | null;
  integrity: string;
  limitations: string[];
  relatedFindings?: { id: string; title: string; severity: string }[];
};
export function EvidenceExplorer({ id }: { id?: string }) {
  const pt = useLocale() === "pt-BR";
  const [rows, setRows] = useState<Evidence[]>([]);
  const [detail, setDetail] = useState<Evidence | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(id ? `/api/evidence/${id}` : `/api/evidence?page=${page}`)
      .then(async (r) => {
        const value = await r.json();
        if (!r.ok) throw new Error(value.error ?? "Request failed");
        return value;
      })
      .then((value) => {
        if (!active) return;
        if (id) setDetail(value);
        else setRows(value);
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
  }, [id, page]);
  return (
    <main className="risk-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">MAS 2.0 · EVIDENCE EXPLORER</span>
          <h1>{pt ? "Explorador de Evidências" : "Evidence Explorer"}</h1>
          <p>
            {pt
              ? "Registros técnicos autorizados e verificação de integridade SHA-256."
              : "Authorized technical records and SHA-256 integrity checks."}
          </p>
        </div>
      </header>
      {error && (
        <div className="engine-error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <section className="panel risk-panel">
          {pt ? "Carregando…" : "Loading…"}
        </section>
      ) : id ? (
        detail ? (
          <>
            <Link href="/evidence" className="small-link">
              ← {pt ? "Todas as evidências" : "All evidence"}
            </Link>
            <section className="panel risk-panel">
              <h2>
                {detail.toolId} · v{detail.toolVersion}
              </h2>
              <div className="risk-meta">
                <span>{new Date(detail.createdAt).toLocaleString()}</span>
                <span>{detail.provenance}</span>
                <span>{detail.integrity}</span>
              </div>
              <p>
                <strong>{pt ? "Alvo" : "Target"}:</strong> {detail.target}
              </p>
              <p>
                <strong>{pt ? "Execução" : "Run"}:</strong> {detail.runId}
              </p>
              <p>
                <strong>SHA-256:</strong> <code>{detail.contentHash}</code>
              </p>
              <p>
                <strong>{pt ? "Limitações" : "Limitations"}:</strong>{" "}
                {detail.limitations.join(" · ")}
              </p>
              <pre>{detail.content}</pre>
              <h3>{pt ? "Achados relacionados" : "Related findings"}</h3>
              {detail.relatedFindings?.length ? (
                detail.relatedFindings.map((finding) => (
                  <p key={finding.id}>
                    <Link href={`/findings/${finding.id}`}>
                      {finding.severity} · {finding.title}
                    </Link>
                  </p>
                ))
              ) : (
                <p>
                  {pt ? "Nenhum achado relacionado." : "No related findings."}
                </p>
              )}
              <small>
                {pt
                  ? "O hash confirma consistência do conteúdo armazenado, não a autenticidade da origem."
                  : "The hash confirms stored content consistency, not source authenticity."}
              </small>
            </section>
          </>
        ) : (
          <section className="panel risk-panel">
            {pt ? "Evidência não encontrada." : "Evidence not found."}
          </section>
        )
      ) : (
        <section className="panel risk-panel">
          <h2>{pt ? "Coletas recentes" : "Recent collections"}</h2>
          {rows.length ? (
            <div className="risk-list">
              {rows.map((item) => (
                <Link
                  href={`/evidence/${item.id}`}
                  className="risk-row"
                  key={item.id}
                >
                  <strong>
                    {item.toolId} v{item.toolVersion}
                  </strong>
                  <span>{item.target}</span>
                  <span>{item.integrity}</span>
                  <time>{new Date(item.createdAt).toLocaleString()}</time>
                </Link>
              ))}
            </div>
          ) : (
            <p>
              {pt
                ? "Nenhuma evidência técnica registrada."
                : "No technical evidence recorded."}
              <br />
              <Link href="/assessments">
                {pt ? "Criar avaliação" : "Create assessment"}
              </Link>
            </p>
          )}
          <div className="risk-pagination">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              {pt ? "Anterior" : "Previous"}
            </Button>
            <span>{page}</span>
            <Button
              variant="outline"
              disabled={rows.length < 50}
              onClick={() => setPage(page + 1)}
            >
              {pt ? "Próxima" : "Next"}
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}
