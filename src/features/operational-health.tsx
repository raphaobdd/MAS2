"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

type Health = {
  status: string;
  mode: string;
  database: string;
  workers: Record<string, { online: boolean; lastHeartbeat: string | null }>;
  tasks: { pending: number; running: number };
  provider: {
    default: string;
    openaiConfigured: boolean;
    externalEnabled: boolean;
  };
  tools: { id: string; available: boolean }[];
};
export function OperationalHealth() {
  const pt = useLocale() === "pt-BR";
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/health", { cache: "no-store" });
        if (!response.ok) throw new Error("health unavailable");
        if (active) {
          setHealth(await response.json());
          setError(false);
        }
      } catch {
        if (active) setError(true);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <section className="panel engine-card operational-health">
      <h2>{pt ? "Saúde operacional" : "Operational health"}</h2>
      {error && (
        <p role="alert">
          {pt
            ? "Não foi possível consultar a saúde."
            : "Health check unavailable."}
        </p>
      )}
      {!health && !error && (
        <p>{pt ? "Verificando componentes…" : "Checking components…"}</p>
      )}
      {health && (
        <>
          <p>
            {pt ? "Aplicação" : "Application"}: {health.status} ·{" "}
            {pt ? "Banco" : "Database"}: {health.database} ·{" "}
            {pt ? "Modo" : "Mode"}: {health.mode}
          </p>
          {Object.entries(health.workers).map(([name, worker]) => (
            <p key={name}>
              {name}:{" "}
              {worker.online
                ? pt
                  ? "disponível"
                  : "online"
                : pt
                  ? "indisponível"
                  : "offline"}{" "}
              · {pt ? "último heartbeat" : "last heartbeat"}:{" "}
              {worker.lastHeartbeat
                ? new Date(worker.lastHeartbeat).toLocaleString()
                : "—"}
            </p>
          ))}
          <p>
            {pt ? "Tarefas pendentes" : "Pending tasks"}: {health.tasks.pending}{" "}
            · {pt ? "em execução" : "running"}: {health.tasks.running}
          </p>
          <p>
            {pt ? "Provedor padrão" : "Default provider"}:{" "}
            {health.provider.default} · OpenAI:{" "}
            {health.provider.openaiConfigured && health.provider.externalEnabled
              ? pt
                ? "configurado e liberado"
                : "configured and enabled"
              : pt
                ? "sem execução externa"
                : "external execution disabled"}
          </p>
          <p>
            {pt ? "Ferramentas" : "Tools"}:{" "}
            {health.tools
              .filter((tool) => tool.available)
              .map((tool) => tool.id)
              .join(", ")}
          </p>
        </>
      )}
    </section>
  );
}
