"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Kind = "assets" | "assessments" | "findings" | "reports" | "connectors";
type Row = Record<string, unknown> & { id: string };
type Field = {
  name: string;
  type?: string;
  options?: string[];
  required?: boolean;
};
const fields: Record<Kind, Field[]> = {
  assets: [
    { name: "name", required: true },
    { name: "type", options: ["API", "Web", "Network", "Code"] },
    {
      name: "environment",
      options: ["Production", "Staging", "Development", "Internal"],
    },
    { name: "criticality", options: ["Critical", "High", "Medium", "Low"] },
  ],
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
    { name: "baseUrl", type: "url", required: true },
  ],
};
const columns: Record<Kind, string[]> = {
  assets: ["name", "type", "environment", "criticality", "status"],
  assessments: ["name", "assetId", "status", "progress"],
  findings: ["title", "assetId", "severity", "status"],
  reports: ["name", "type", "status", "content"],
  connectors: ["name", "baseUrl", "status"],
};

export function OperationalPage({ kind }: { kind: Kind }) {
  const pt = useLocale() === "pt-BR";
  const { data: session, isPending, refetch } = authClient.useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [assetRows, setAssetRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);

  useEffect(() => {
    if (!session) return;
    let active = true;
    Promise.all([
      fetch(`/api/resources/${kind}`).then((r) => r.json()),
      kind === "assets"
        ? Promise.resolve([])
        : fetch("/api/resources/assets").then((r) => r.json()),
    ])
      .then(([items, assetItems]) => {
        if (!active) return;
        if (Array.isArray(items)) setRows(items);
        else setError(items.error ?? "Request failed");
        if (Array.isArray(assetItems)) setAssetRows(assetItems);
      })
      .catch((cause) => {
        if (active) setError(String(cause));
      });
    return () => {
      active = false;
    };
  }, [kind, session]);

  async function authenticate(form: FormData) {
    setError("");
    setBusy(true);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const result = register
      ? await authClient.signUp.email({
          name: String(form.get("name")),
          email,
          password,
        })
      : await authClient.signIn.email({ email, password });
    if (result.error) setError(result.error.message ?? "Authentication failed");
    else await refetch();
    setBusy(false);
  }

  async function create(form: FormData) {
    setError("");
    setBusy(true);
    const body = Object.fromEntries(form.entries());
    const response = await fetch(`/api/resources/${kind}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (response.ok) {
      setRows((current) => [result, ...current]);
      if (kind === "assets") setAssetRows((current) => [result, ...current]);
    } else setError(result.error ?? "Request failed");
    setBusy(false);
  }

  async function generateReport(id: string) {
    setError("");
    setBusy(true);
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "report", reportId: id }),
    });
    const result = await response.json();
    if (response.ok)
      setError(
        pt
          ? "Relatório na fila. Atualize após o worker processar."
          : "Report queued. Refresh after the worker processes it.",
      );
    else setError(result.error ?? "Request failed");
    setBusy(false);
  }

  async function changeStatus(row: Row, status: string) {
    setError("");
    setBusy(true);
    const response = await fetch(`/api/resources/${kind}/${row.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const result = await response.json();
    if (response.ok)
      setRows((current) =>
        current.map((item) => (item.id === row.id ? result : item)),
      );
    else setError(result.error ?? "Request failed");
    setBusy(false);
  }

  async function syncConnector(id: string) {
    setError("");
    setBusy(true);
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "connector", connectorId: id }),
    });
    const result = await response.json();
    setError(
      response.ok
        ? pt
          ? "Sincronização na fila."
          : "Sync queued."
        : (result.error ?? "Request failed"),
    );
    setBusy(false);
  }

  if (isPending)
    return (
      <div className="panel setting-panel">
        {pt ? "Carregando sessão…" : "Loading session…"}
      </div>
    );
  if (!session)
    return (
      <div className="panel setting-panel" style={{ maxWidth: 520 }}>
        <h1>
          {register
            ? pt
              ? "Criar conta"
              : "Create account"
            : pt
              ? "Entrar"
              : "Sign in"}
        </h1>
        <p>
          {pt
            ? "Entre para acessar seus dados operacionais."
            : "Sign in to access your operational data."}
        </p>
        <form action={authenticate} className="operational-form">
          {register && (
            <label>
              {pt ? "Nome" : "Name"}
              <input name="name" required maxLength={100} />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <label>
            {pt ? "Senha" : "Password"}
            <input name="password" type="password" minLength={8} required />
          </label>
          <button className="primary-btn" disabled={busy} type="submit">
            {register
              ? pt
                ? "Cadastrar"
                : "Register"
              : pt
                ? "Entrar"
                : "Sign in"}
          </button>
        </form>
        <button
          className="small-link"
          type="button"
          onClick={() => setRegister(!register)}
        >
          {register
            ? pt
              ? "Já tenho conta"
              : "I have an account"
            : pt
              ? "Criar conta"
              : "Create account"}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    );

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">LIVE DATA</span>
          <h1>{kind[0].toUpperCase() + kind.slice(1)}</h1>
          <p>{session.user.email}</p>
        </div>
        <button
          className="small-link"
          type="button"
          onClick={() => authClient.signOut().then(() => refetch())}
        >
          {pt ? "Sair" : "Sign out"}
        </button>
      </div>
      <div className="panel setting-panel" style={{ marginBottom: 18 }}>
        <h2>{pt ? "Adicionar" : "Add"}</h2>
        <form action={create} className="operational-form operational-form-row">
          {fields[kind].map((field) => (
            <label key={field.name} htmlFor={`field-${field.name}`}>
              {field.name}
              {field.name === "assetId" ? (
                <select id={`field-${field.name}`} name="assetId" required>
                  {assetRows.map((asset) => (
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
          <button
            className="primary-btn"
            type="submit"
            disabled={
              busy ||
              ((kind === "assessments" || kind === "findings") &&
                assetRows.length === 0)
            }
          >
            {pt ? "Salvar" : "Save"}
          </button>
        </form>
        {kind === "connectors" && (
          <p>
            {pt
              ? "Configurações ficam desativadas até aprovação e execução no processo isolado."
              : "Configurations remain disabled until approved and run in the isolated process."}
          </p>
        )}
        {error && <output>{error}</output>}
      </div>
      <div className="panel">
        <div className="panel-head">
          <h2>{pt ? "Registros" : "Records"}</h2>
          <span className="badge">{rows.length}</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {columns[kind].map((column) => (
                  <th key={column}>{column}</th>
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
                          assetRows.find((asset) => asset.id === row[column])
                            ?.name ?? row[column],
                        )
                      ) : (
                        String(row[column] ?? "—").slice(0, 300)
                      )}
                    </td>
                  ))}
                  <td>
                    {kind === "reports" ? (
                      <button
                        className="small-link"
                        type="button"
                        disabled={busy}
                        onClick={() => generateReport(row.id)}
                      >
                        {pt ? "Gerar" : "Generate"}
                      </button>
                    ) : kind === "connectors" ? (
                      <>
                        <button
                          className="small-link"
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            changeStatus(
                              row,
                              row.status === "enabled" ? "disabled" : "enabled",
                            )
                          }
                        >
                          {row.status === "enabled"
                            ? pt
                              ? "Desativar"
                              : "Disable"
                            : pt
                              ? "Ativar"
                              : "Enable"}
                        </button>
                        {row.status === "enabled" && (
                          <button
                            className="small-link"
                            type="button"
                            disabled={busy}
                            onClick={() => syncConnector(row.id)}
                          >
                            {pt ? "Sincronizar" : "Sync"}
                          </button>
                        )}
                      </>
                    ) : (
                      <select
                        aria-label={pt ? "Alterar status" : "Change status"}
                        value={String(row.status)}
                        disabled={busy}
                        onChange={(event) =>
                          changeStatus(row, event.target.value)
                        }
                      >
                        {(kind === "assets"
                          ? ["Pending", "Monitored"]
                          : kind === "assessments"
                            ? ["Planned", "In review", "Completed"]
                            : ["Open", "In review", "Resolved"]
                        ).map((status) => (
                          <option key={status}>{status}</option>
                        ))}
                      </select>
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
      </div>
    </>
  );
}
