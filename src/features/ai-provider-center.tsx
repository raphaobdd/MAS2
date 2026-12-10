"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

type Provider = "openai" | "google" | "xai" | "anthropic";
type RecordRow = {
  provider: Provider;
  model: string;
  enabled: boolean;
  isDefault: boolean;
  configured: boolean;
  keySuffix: string | null;
  testStatus: string;
  docs: string;
};
const providers: { id: Provider; name: string; docs: string }[] = [
  {
    id: "openai",
    name: "OpenAI",
    docs: "https://platform.openai.com/docs/models",
  },
  {
    id: "google",
    name: "Google Gemini",
    docs: "https://ai.google.dev/gemini-api/docs/models",
  },
  { id: "xai", name: "xAI / Grok", docs: "https://docs.x.ai/docs/models" },
  {
    id: "anthropic",
    name: "Anthropic / Claude",
    docs: "https://docs.anthropic.com/en/docs/about-claude/models/overview",
  },
];
const statusPt: Record<string, string> = {
  unconfigured: "Não configurado",
  untested: "Configurado, não testado",
  invalid_credential: "Credencial inválida",
  model_unavailable: "Modelo indisponível",
  rate_limited: "Limite excedido",
  connection_failed: "Falha de conexão",
  validated: "Conexão validada",
};

export function AiProviderCenter({ canManage }: { canManage: boolean }) {
  const pt = useLocale() === "pt-BR";
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const response = await fetch("/api/engine/providers");
    if (response.ok) setRows((await response.json()).providers);
  }
  useEffect(() => {
    let active = true;
    fetch("/api/engine/providers")
      .then((response) => response.json())
      .then((value) => {
        if (active) setRows(value.providers ?? []);
      })
      .catch(() => {
        if (active) setMessage("Provider status unavailable");
      });
    return () => {
      active = false;
    };
  }, []);
  async function call(
    method: string,
    body: unknown,
    url = "/api/engine/providers",
  ) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: method === "DELETE" ? undefined : JSON.stringify(body),
      });
      const result = await response.json();
      setMessage(
        response.ok
          ? (result.warning ??
              (pt ? "Configuração atualizada." : "Configuration updated."))
          : (result.error ?? result.status ?? "Request failed"),
      );
      await refresh();
    } catch {
      setMessage(pt ? "Falha na conexão local." : "Local connection failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel engine-card ai-provider-center">
      <h2>{pt ? "Central de provedores de IA" : "AI provider center"}</h2>
      <p>
        {pt
          ? "Cadastre a chave no servidor. Testar conexão é uma chamada externa explícita, com dados sintéticos, que pode gerar cobrança. Abrir esta tela não faz chamadas externas."
          : "Save the key on the server. Test connection is an explicit external call with synthetic data and may incur charges. Opening this page makes no external calls."}
      </p>
      {message && <output>{message}</output>}
      <div className="engine-grid">
        <div className="engine-card">
          <h3>Mock Provider</h3>
          <p>
            {pt
              ? "Disponível sem chave e sem custo de IA."
              : "Available without a key or AI cost."}
          </p>
        </div>
        {providers.map((provider) => (
          <ProviderCard
            key={provider.id}
            provider={provider}
            row={rows.find((r) => r.provider === provider.id)}
            canManage={canManage && !busy}
            pt={pt}
            call={call}
          />
        ))}
      </div>
    </section>
  );
}

function ProviderCard({
  provider,
  row,
  canManage,
  pt,
  call,
}: {
  provider: (typeof providers)[number];
  row?: RecordRow;
  canManage: boolean;
  pt: boolean;
  call: (method: string, body: unknown, url?: string) => Promise<void>;
}) {
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [isDefault, setIsDefault] = useState(false);
  const [tokens, setTokens] = useState(1000);
  const [timeout, setTimeoutValue] = useState(20000);
  useEffect(() => {
    setModel(row?.model ?? "");
    setEnabled(row?.enabled ?? false);
    setIsDefault(row?.isDefault ?? false);
  }, [row?.model, row?.enabled, row?.isDefault]);
  return (
    <div className="engine-card">
      <h3>{provider.name}</h3>
      <p>
        {pt
          ? statusPt[row?.testStatus ?? "unconfigured"]
          : (row?.testStatus ?? "unconfigured")}
        {row?.keySuffix && ` · ${row.keySuffix}`}
      </p>
      <label>
        {pt ? "Modelo" : "Model"}
        <input
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="model-id"
          disabled={!canManage}
        />
      </label>
      <p>
        <a href={provider.docs} target="_blank" rel="noreferrer">
          {pt ? "Catálogo oficial de modelos ↗" : "Official model catalog ↗"}
        </a>
      </p>
      <label>
        {row?.configured
          ? pt
            ? "Substituir API Key"
            : "Replace API key"
          : "API Key"}
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          disabled={!canManage}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          disabled={!canManage}
        />{" "}
        {pt ? "Ativo" : "Enabled"}
      </label>
      <label>
        <input
          type="checkbox"
          checked={isDefault}
          onChange={(e) => setIsDefault(e.target.checked)}
          disabled={!canManage}
        />{" "}
        {pt ? "Padrão da organização" : "Organization default"}
      </label>
      <label>
        {pt ? "Máximo de tokens de saída" : "Max output tokens"}
        <input
          type="number"
          min="1"
          max="1000"
          value={tokens}
          onChange={(e) => setTokens(Number(e.target.value))}
          disabled={!canManage}
        />
      </label>
      <label>
        {pt ? "Timeout (ms)" : "Timeout (ms)"}
        <input
          type="number"
          min="1000"
          max="60000"
          value={timeout}
          onChange={(e) => setTimeoutValue(Number(e.target.value))}
          disabled={!canManage}
        />
      </label>
      <div className="engine-actions">
        <button
          type="button"
          disabled={!canManage || !model}
          onClick={() => {
            void call("PUT", {
              provider: provider.id,
              model,
              ...(key ? { apiKey: key } : {}),
              enabled,
              isDefault,
              limits: { maxOutputTokens: tokens, timeoutMs: timeout },
            });
            setKey("");
          }}
        >
          {pt ? "Salvar" : "Save"}
        </button>
        <button
          type="button"
          disabled={!canManage || !row?.configured}
          onClick={() =>
            void call(
              "POST",
              { provider: provider.id },
              "/api/engine/providers/test",
            )
          }
        >
          {pt ? "Testar conexão" : "Test connection"}
        </button>
        <button
          type="button"
          disabled={!canManage || !row?.configured}
          onClick={() =>
            void call(
              "DELETE",
              null,
              `/api/engine/providers?provider=${provider.id}`,
            )
          }
        >
          {pt ? "Excluir chave" : "Delete key"}
        </button>
      </div>
    </div>
  );
}
