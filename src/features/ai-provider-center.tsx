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
      <AiExecutionPolicy canManage={canManage} pt={pt} />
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

function AiExecutionPolicy({
  canManage,
  pt,
}: {
  canManage: boolean;
  pt: boolean;
}) {
  const [enabled, setEnabled] = useState(false);
  const [allowedProviders, setAllowedProviders] = useState<Provider[]>([]);
  const [dataCategories, setDataCategories] = useState<string[]>([
    "objective",
    "asset_name",
  ]);
  const [maxCallsPerRun, setMaxCallsPerRun] = useState(4);
  const [confirmed, setConfirmed] = useState(false);
  const [globalAllowed, setGlobalAllowed] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    fetch("/api/engine/policy")
      .then((response) => response.json())
      .then((value) => {
        setEnabled(value.enabled ?? false);
        setAllowedProviders(value.allowedProviders ?? []);
        setDataCategories(value.dataCategories ?? ["objective", "asset_name"]);
        setMaxCallsPerRun(value.maxCallsPerRun ?? 4);
        setGlobalAllowed(value.globalAllowed ?? false);
      })
      .catch(() =>
        setMessage(pt ? "Política indisponível." : "Policy unavailable."),
      );
  }, [pt]);
  async function save(nextEnabled: boolean) {
    const response = await fetch("/api/engine/policy", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        enabled: nextEnabled,
        allowedProviders,
        dataCategories,
        maxCallsPerRun,
        ...(nextEnabled ? { confirmTransmissionAndCharges: confirmed } : {}),
      }),
    });
    const result = await response.json();
    if (response.ok) {
      setEnabled(nextEnabled);
      setConfirmed(false);
      setMessage(pt ? "Política atualizada." : "Policy updated.");
    } else setMessage(result.error ?? "Request failed");
  }
  return (
    <div className="engine-card ai-policy-card">
      <h2>{pt ? "Política de IA externa" : "External AI policy"}</h2>
      <p>
        {pt
          ? "A autorização da organização não substitui a confirmação de cada avaliação. O bloqueio emergencial do servidor prevalece."
          : "Organization authorization does not replace consent for each assessment. The server emergency lock takes precedence."}
      </p>
      <p>
        {pt ? "Estado" : "Status"}:{" "}
        {enabled
          ? pt
            ? "habilitada"
            : "enabled"
          : pt
            ? "desabilitada"
            : "disabled"}{" "}
        ·{" "}
        {globalAllowed
          ? pt
            ? "servidor permite"
            : "server permits"
          : pt
            ? "bloqueio global ativo"
            : "global lock active"}
      </p>
      <fieldset disabled={!canManage}>
        <legend>{pt ? "Provedores autorizados" : "Allowed providers"}</legend>
        {providers.map((provider) => (
          <label key={provider.id}>
            <input
              type="checkbox"
              checked={allowedProviders.includes(provider.id)}
              onChange={(event) =>
                setAllowedProviders((current) =>
                  event.target.checked
                    ? [...current, provider.id]
                    : current.filter((item) => item !== provider.id),
                )
              }
            />{" "}
            {provider.name}
          </label>
        ))}
      </fieldset>
      <fieldset disabled={!canManage}>
        <legend>
          {pt ? "Categorias de dados permitidas" : "Allowed data categories"}
        </legend>
        {(
          [
            "objective",
            "asset_name",
            "supplied_evidence",
            "technical_evidence",
            "agent_results",
          ] as const
        ).map((category) => (
          <label key={category}>
            <input
              type="checkbox"
              checked={dataCategories.includes(category)}
              onChange={(event) =>
                setDataCategories((current) =>
                  event.target.checked
                    ? [...current, category]
                    : current.filter((item) => item !== category),
                )
              }
            />{" "}
            {category}
          </label>
        ))}
      </fieldset>
      <label>
        {pt
          ? "Máximo de chamadas por avaliação"
          : "Maximum calls per assessment"}
        <input
          type="number"
          min="1"
          max="16"
          value={maxCallsPerRun}
          disabled={!canManage}
          onChange={(event) => setMaxCallsPerRun(Number(event.target.value))}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={confirmed}
          disabled={!canManage}
          onChange={(event) => setConfirmed(event.target.checked)}
        />{" "}
        {pt
          ? "Confirmo a transmissão das categorias selecionadas e a possibilidade de cobrança."
          : "I confirm transmission of the selected data categories and possible charges."}
      </label>
      <div className="engine-actions">
        <button
          type="button"
          disabled={!canManage || !confirmed || !globalAllowed}
          onClick={() => void save(true)}
        >
          {pt ? "Habilitar / salvar" : "Enable / save"}
        </button>
        <button
          type="button"
          disabled={!canManage || !enabled}
          onClick={() => void save(false)}
        >
          {pt ? "Revogar" : "Revoke"}
        </button>
      </div>
      {message && <output>{message}</output>}
    </div>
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
