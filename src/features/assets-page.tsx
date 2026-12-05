"use client";

import {
  Archive,
  ArrowClockwise,
  MagnifyingGlass,
  Plus,
} from "@phosphor-icons/react";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { assetTypes, criticalities, environments } from "@/lib/asset-options";

type Asset = {
  id: string;
  name: string;
  type: string;
  identifier: string;
  description: string;
  environment: string;
  criticality: string;
  status: string;
  tags: string[];
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};
type Page = { items: Asset[]; total: number; page: number; pageSize: number };
const empty: Page = { items: [], total: 0, page: 1, pageSize: 10 };

function AssetFields({ asset }: { asset?: Asset }) {
  const pt = useLocale() === "pt-BR";
  const [type, setType] = useState(asset?.type ?? "Web Application");
  return (
    <div className="asset-form-grid">
      <label htmlFor="asset-name">
        {pt ? "Nome" : "Name"}
        <input
          id="asset-name"
          name="name"
          defaultValue={asset?.name}
          required
          maxLength={200}
        />
      </label>
      <label htmlFor="asset-type">
        {pt ? "Tipo" : "Type"}
        <select
          id="asset-type"
          name="type"
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          {assetTypes.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label htmlFor="asset-identifier">
        {pt ? "Identificador técnico" : "Technical identifier"}
        <input
          id="asset-identifier"
          name="identifier"
          defaultValue={asset?.identifier}
          required
          maxLength={255}
          placeholder={
            type === "Domain"
              ? "example.com"
              : type === "IP Address"
                ? "192.0.2.10"
                : type === "Network"
                  ? "10.0.0.0/24"
                  : type === "API"
                    ? "https://api.example.com"
                    : ""
          }
        />
      </label>
      <label htmlFor="asset-environment">
        {pt ? "Ambiente" : "Environment"}
        <select
          id="asset-environment"
          name="environment"
          defaultValue={asset?.environment ?? "Production"}
        >
          {environments.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label htmlFor="asset-criticality">
        {pt ? "Criticidade" : "Criticality"}
        <select
          id="asset-criticality"
          name="criticality"
          defaultValue={asset?.criticality ?? "Medium"}
        >
          {criticalities.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label htmlFor="asset-status">
        Status
        <select
          id="asset-status"
          name="status"
          defaultValue={asset?.status ?? "Pending"}
        >
          <option>Pending</option>
          <option>Monitored</option>
        </select>
      </label>
      <label htmlFor="asset-tags">
        Tags
        <input
          id="asset-tags"
          name="tags"
          defaultValue={asset?.tags.join(", ")}
          placeholder="production, customer"
        />
      </label>
      <label htmlFor="asset-description" className="asset-wide">
        {pt ? "Descrição" : "Description"}
        <textarea
          id="asset-description"
          name="description"
          defaultValue={asset?.description}
          maxLength={5000}
          rows={3}
        />
      </label>
    </div>
  );
}

export function AssetsPage() {
  const pt = useLocale() === "pt-BR";
  const [data, setData] = useState<Page>(empty);
  const [role, setRole] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [environment, setEnvironment] = useState("");
  const [criticality, setCriticality] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [direction, setDirection] = useState("desc");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Asset | "new" | null>(null);
  const canWrite = role === "OWNER" || role === "ADMIN" || role === "ANALYST";

  useEffect(() => {
    Promise.all([
      fetch("/api/organization").then((r) => r.json()),
      fetch("/api/organization/members").then((r) => r.json()),
    ])
      .then(([org, members]) => {
        setRole(org.role ?? "");
        if (Array.isArray(members))
          setNames(
            Object.fromEntries(
              members.map((item: { userId: string; name: string }) => [
                item.userId,
                item.name,
              ]),
            ),
          );
      })
      .catch(() => {});
  }, []);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "10",
        sort,
        direction,
      });
      params.set("_refresh", String(refresh));
      if (search) params.set("query", search);
      if (type) params.set("type", type);
      if (environment) params.set("environment", environment);
      if (criticality) params.set("criticality", criticality);
      if (status) params.set("status", status);
      const response = await fetch(`/api/assets?${params}`, { signal });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Could not load assets");
      setData(result);
    },
    [
      page,
      sort,
      direction,
      search,
      type,
      environment,
      criticality,
      status,
      refresh,
    ],
  );
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    load(controller.signal)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(String(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load]);

  async function save(form: FormData) {
    if (!canWrite) return;
    setBusy(true);
    setError("");
    const body = {
      ...Object.fromEntries(form.entries()),
      tags: String(form.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
    const current = editing;
    const response = await fetch(
      current && current !== "new"
        ? `/api/assets/${current.id}`
        : "/api/assets",
      {
        method: current && current !== "new" ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    const result = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(result.error ?? "Request failed");
      return;
    }
    setEditing(null);
    setRefresh((value) => value + 1);
  }
  async function archive(asset: Asset) {
    if (
      !canWrite ||
      !window.confirm(
        pt
          ? `Arquivar ${asset.name}? O histórico será preservado.`
          : `Archive ${asset.name}? History will be preserved.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    const response = await fetch(`/api/assets/${asset.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ archived: true }),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(result.error ?? "Request failed");
      return;
    }
    setEditing(null);
    setRefresh((value) => value + 1);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ASSET MANAGEMENT</span>
          <h1>{pt ? "Ativos" : "Assets"}</h1>
          <p>
            {pt
              ? "Inventário da organização. Cadastrar não autoriza avaliações nem scanners."
              : "Organization inventory. Registration does not authorize assessments or scanners."}
          </p>
        </div>
        {canWrite && (
          <Button type="button" onClick={() => setEditing("new")}>
            <Plus size={16} />
            {pt ? "Novo ativo" : "New asset"}
          </Button>
        )}
      </div>
      <div className="metrics asset-summary">
        <div className="panel metric">
          <span>{pt ? "Ativos encontrados" : "Matching assets"}</span>
          <strong className="metric-value">{data.total}</strong>
        </div>
        <div className="panel metric">
          <span>{pt ? "Página" : "Page"}</span>
          <strong className="metric-value">{data.page}</strong>
        </div>
        <div className="panel metric">
          <span>{pt ? "Escopo" : "Scope"}</span>
          <strong className="metric-value">
            {pt ? "Organização" : "Organization"}
          </strong>
        </div>
      </div>
      {editing && (
        <div className="panel setting-panel asset-editor">
          <div className="panel-head">
            <h2>
              {editing === "new"
                ? pt
                  ? "Cadastrar ativo"
                  : "Register asset"
                : pt
                  ? "Editar ativo"
                  : "Edit asset"}
            </h2>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(null)}
            >
              {pt ? "Fechar" : "Close"}
            </Button>
          </div>
          <form action={save} className="operational-form">
            <fieldset
              disabled={
                !canWrite || (editing !== "new" && !!editing.archivedAt)
              }
            >
              <AssetFields
                key={editing === "new" ? "new" : editing.id}
                asset={editing === "new" ? undefined : editing}
              />
            </fieldset>
            {canWrite && (editing === "new" || !editing.archivedAt) && (
              <div className="asset-form-actions">
                <Button type="submit" disabled={busy}>
                  {pt ? "Salvar ativo" : "Save asset"}
                </Button>
                {editing !== "new" && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => archive(editing)}
                  >
                    <Archive size={15} />
                    {pt ? "Arquivar" : "Archive"}
                  </Button>
                )}
              </div>
            )}
          </form>
        </div>
      )}
      <div className="panel asset-table-panel">
        <div className="asset-toolbar">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setSearch(query);
            }}
            className="asset-search"
          >
            <MagnifyingGlass size={17} />
            <input
              aria-label={pt ? "Pesquisar ativos" : "Search assets"}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={pt ? "Nome ou identificador" : "Name or identifier"}
            />
            <Button type="submit" variant="ghost">
              {pt ? "Buscar" : "Search"}
            </Button>
          </form>
          <select
            aria-label={pt ? "Tipo" : "Type"}
            value={type}
            onChange={(event) => {
              setPage(1);
              setType(event.target.value);
            }}
          >
            <option value="">{pt ? "Todos os tipos" : "All types"}</option>
            {assetTypes.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label={pt ? "Ambiente" : "Environment"}
            value={environment}
            onChange={(event) => {
              setPage(1);
              setEnvironment(event.target.value);
            }}
          >
            <option value="">
              {pt ? "Todos os ambientes" : "All environments"}
            </option>
            {environments.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label={pt ? "Criticidade" : "Criticality"}
            value={criticality}
            onChange={(event) => {
              setPage(1);
              setCriticality(event.target.value);
            }}
          >
            <option value="">
              {pt ? "Toda criticidade" : "All criticalities"}
            </option>
            {criticalities.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="Status"
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
          >
            <option value="">{pt ? "Ativos atuais" : "Current assets"}</option>
            <option>Pending</option>
            <option>Monitored</option>
            <option>Archived</option>
          </select>
          <select
            aria-label={pt ? "Ordenar" : "Sort"}
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="createdAt">{pt ? "Mais recentes" : "Newest"}</option>
            <option value="name">{pt ? "Nome" : "Name"}</option>
            <option value="type">{pt ? "Tipo" : "Type"}</option>
            <option value="criticality">
              {pt ? "Criticidade" : "Criticality"}
            </option>
            <option value="updatedAt">{pt ? "Atualização" : "Updated"}</option>
          </select>
          <Button
            type="button"
            variant="ghost"
            aria-label={pt ? "Inverter ordem" : "Reverse order"}
            onClick={() => setDirection(direction === "asc" ? "desc" : "asc")}
          >
            {direction === "asc" ? "↑" : "↓"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-label={pt ? "Atualizar" : "Refresh"}
            onClick={() => setRefresh((value) => value + 1)}
          >
            <ArrowClockwise size={16} />
          </Button>
        </div>
        {error && <output className="form-error">{error}</output>}
        {loading ? (
          <div className="empty-state">
            {pt ? "Carregando ativos…" : "Loading assets…"}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{pt ? "Ativo" : "Asset"}</th>
                  <th>{pt ? "Tipo" : "Type"}</th>
                  <th>{pt ? "Ambiente" : "Environment"}</th>
                  <th>{pt ? "Criticidade" : "Criticality"}</th>
                  <th>Status</th>
                  <th>{pt ? "Criado por" : "Created by"}</th>
                  <th>{pt ? "Atualizado" : "Updated"}</th>
                  <th>{pt ? "Ação" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((asset) => (
                  <tr key={asset.id}>
                    <td>
                      <strong>{asset.name}</strong>
                      <small className="asset-identifier">
                        {asset.identifier}
                      </small>
                    </td>
                    <td>{asset.type}</td>
                    <td>{asset.environment}</td>
                    <td>
                      <span className={`badge ${asset.criticality}`}>
                        {asset.criticality}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${asset.status}`}>
                        {asset.status}
                      </span>
                    </td>
                    <td>{names[asset.ownerId] ?? asset.ownerId.slice(0, 8)}</td>
                    <td>{new Date(asset.updatedAt).toLocaleDateString()}</td>
                    <td>
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() => setEditing(asset)}
                      >
                        {canWrite && !asset.archivedAt
                          ? pt
                            ? "Editar"
                            : "Edit"
                          : pt
                            ? "Ver"
                            : "View"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.items.length === 0 && (
              <div className="empty-state">
                <strong>
                  {pt ? "Nenhum ativo encontrado" : "No assets found"}
                </strong>
                <p>
                  {pt
                    ? "Ajuste os filtros ou cadastre o primeiro ativo."
                    : "Adjust filters or register the first asset."}
                </p>
              </div>
            )}
          </div>
        )}
        <div className="asset-pagination">
          <span>
            {data.total} {pt ? "registros" : "records"}
          </span>
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
            >
              {pt ? "Anterior" : "Previous"}
            </Button>
            <span>
              {page} / {Math.max(1, Math.ceil(data.total / 10))}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={page * 10 >= data.total || loading}
              onClick={() => setPage(page + 1)}
            >
              {pt ? "Próxima" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
