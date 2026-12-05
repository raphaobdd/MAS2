"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

type Organization = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  role: string;
};
type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
};
type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  acceptedAt: string | null;
};
type Audit = {
  id: string;
  action: string;
  resource: string;
  resourceId: string;
  createdAt: string;
};

export function OrganizationManagement() {
  const pt = useLocale() === "pt-BR";
  const { data: session, isPending } = authClient.useSession();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState("");
  const [detail, setDetail] = useState<
    Organization & { description?: string | null }
  >();
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch("/api/organizations");
    if (!response.ok) throw new Error("Could not load organizations");
    const data = await response.json();
    setOrganizations(data.organizations);
    setActiveId(data.activeOrganizationId ?? "");
    if (!data.activeOrganizationId) return;
    const [org, memberList, invites, events] = await Promise.all([
      fetch("/api/organization").then((r) => r.json()),
      fetch("/api/organization/members").then((r) => r.json()),
      fetch("/api/organization/invitations").then((r) =>
        r.ok ? r.json() : [],
      ),
      fetch("/api/audit").then((r) => (r.ok ? r.json() : [])),
    ]);
    setDetail(org);
    setMembers(Array.isArray(memberList) ? memberList : []);
    setInvitations(Array.isArray(invites) ? invites : []);
    setAudit(Array.isArray(events) ? events : []);
  }, []);
  useEffect(() => {
    if (session) load().catch((cause) => setError(String(cause)));
  }, [session, load]);

  async function send(path: string, method: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Request failed");
      await load();
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function update(form: FormData) {
    await send("/api/organization", "PATCH", {
      name: form.get("name"),
      description: form.get("description"),
      logoUrl: form.get("logoUrl") || null,
    });
  }
  async function invite(form: FormData) {
    const result = await send("/api/organization/invitations", "POST", {
      email: form.get("email"),
      role: form.get("role"),
    });
    if (result) setInviteUrl(result.inviteUrl);
  }
  async function switchOrg(id: string) {
    const result = await send("/api/organizations/active", "POST", {
      organizationId: id,
    });
    if (result) window.location.reload();
  }
  if (isPending)
    return (
      <div className="panel setting-panel">
        {pt ? "Carregando…" : "Loading…"}
      </div>
    );
  if (!session)
    return (
      <div className="panel setting-panel">
        <h1>{pt ? "Entre para continuar" : "Sign in to continue"}</h1>
        <Link className="primary-btn" href="/login">
          {pt ? "Entrar" : "Sign in"}
        </Link>
      </div>
    );
  const role = detail?.role;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ENTERPRISE CORE</span>
          <h1>{pt ? "Organizações" : "Organizations"}</h1>
          <p>
            {pt
              ? "Gerencie equipes, acessos e convites."
              : "Manage teams, access and invitations."}
          </p>
        </div>
        <Link className="primary-btn" href="/onboarding">
          {pt ? "Nova organização" : "New organization"}
        </Link>
      </div>
      <div className="panel setting-panel">
        <h2>{pt ? "Organização ativa" : "Active organization"}</h2>
        <select
          className="select-control"
          value={activeId}
          onChange={(event) => switchOrg(event.target.value)}
          aria-label={pt ? "Organização ativa" : "Active organization"}
        >
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name} · {org.role}
            </option>
          ))}
        </select>
        {organizations.length === 0 && (
          <p>
            {pt
              ? "Nenhuma organização. Crie uma ou aceite um convite."
              : "No organizations. Create one or accept an invitation."}{" "}
            <Link href="/invite">
              {pt ? "Aceitar convite" : "Accept invitation"}
            </Link>
          </p>
        )}
      </div>
      {detail && (
        <>
          <div className="settings-grid" style={{ marginTop: 18 }}>
            <div className="panel setting-panel">
              <h2>{pt ? "Perfil da organização" : "Organization profile"}</h2>
              <form action={update} className="operational-form">
                <label htmlFor="profile-name">
                  {pt ? "Nome" : "Name"}
                  <input
                    id="profile-name"
                    name="name"
                    defaultValue={detail.name}
                    required
                    maxLength={100}
                    disabled={role !== "OWNER"}
                  />
                </label>
                <label htmlFor="profile-description">
                  {pt ? "Descrição" : "Description"}
                  <input
                    id="profile-description"
                    name="description"
                    defaultValue={detail.description ?? ""}
                    maxLength={1000}
                    disabled={role !== "OWNER"}
                  />
                </label>
                <label htmlFor="profile-logo">
                  {pt ? "URL do logotipo (HTTPS)" : "Logo URL (HTTPS)"}
                  <input
                    id="profile-logo"
                    name="logoUrl"
                    type="url"
                    defaultValue={detail.logoUrl ?? ""}
                    disabled={role !== "OWNER"}
                  />
                </label>
                {role === "OWNER" && (
                  <Button type="submit" disabled={busy}>
                    {pt ? "Salvar alterações" : "Save changes"}
                  </Button>
                )}
              </form>
            </div>
            <div className="panel setting-panel">
              <h2>{pt ? "Convites" : "Invitations"}</h2>
              {(role === "OWNER" || role === "ADMIN") && (
                <form action={invite} className="operational-form">
                  <label htmlFor="invite-email">
                    Email
                    <input
                      id="invite-email"
                      name="email"
                      type="email"
                      required
                    />
                  </label>
                  <label htmlFor="invite-role">
                    {pt ? "Perfil" : "Role"}
                    <select id="invite-role" name="role">
                      {(role === "OWNER"
                        ? ["VIEWER", "ANALYST", "ADMIN", "OWNER"]
                        : ["VIEWER", "ANALYST"]
                      ).map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                  <Button type="submit" disabled={busy}>
                    {pt ? "Criar link de convite" : "Create invitation link"}
                  </Button>
                </form>
              )}
              {inviteUrl && (
                <div className="invitation-link">
                  <p>
                    {pt
                      ? "Copie este link agora. Nenhum email foi enviado."
                      : "Copy this link now. No email was sent."}
                  </p>
                  <input
                    readOnly
                    value={inviteUrl}
                    aria-label={pt ? "Link de convite" : "Invitation link"}
                  />
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => navigator.clipboard.writeText(inviteUrl)}
                  >
                    {pt ? "Copiar" : "Copy"}
                  </Button>
                </div>
              )}
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>{pt ? "Perfil" : "Role"}</th>
                      <th>{pt ? "Expira" : "Expires"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invitations.map((item) => (
                      <tr key={item.id}>
                        <td>{item.email}</td>
                        <td>{item.role}</td>
                        <td>
                          {item.acceptedAt
                            ? pt
                              ? "Aceito"
                              : "Accepted"
                            : new Date(item.expiresAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-head">
              <h2>{pt ? "Membros" : "Members"}</h2>
              <span className="badge">{members.length}</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{pt ? "Nome" : "Name"}</th>
                    <th>Email</th>
                    <th>{pt ? "Perfil" : "Role"}</th>
                    <th>{pt ? "Ações" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((item) => {
                    const canEdit =
                      role === "OWNER" ||
                      (role === "ADMIN" &&
                        ["ANALYST", "VIEWER"].includes(item.role));
                    return (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>{item.email}</td>
                        <td>{item.role}</td>
                        <td>
                          {canEdit && (
                            <>
                              <select
                                aria-label={`${item.email} role`}
                                value={item.role}
                                disabled={busy}
                                onChange={(event) =>
                                  send("/api/organization/members", "PATCH", {
                                    memberId: item.id,
                                    role: event.target.value,
                                  })
                                }
                              >
                                {(role === "OWNER"
                                  ? ["OWNER", "ADMIN", "ANALYST", "VIEWER"]
                                  : ["ANALYST", "VIEWER"]
                                ).map((option) => (
                                  <option key={option}>{option}</option>
                                ))}
                              </select>
                              <Button
                                variant="ghost"
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  send("/api/organization/members", "DELETE", {
                                    memberId: item.id,
                                  })
                                }
                              >
                                {pt ? "Remover" : "Remove"}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          {(role === "OWNER" || role === "ADMIN") && (
            <div className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head">
                <h2>{pt ? "Atividade recente" : "Recent activity"}</h2>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{pt ? "Data" : "Date"}</th>
                      <th>{pt ? "Ação" : "Action"}</th>
                      <th>{pt ? "Recurso" : "Resource"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((event) => (
                      <tr key={event.id}>
                        <td>{new Date(event.createdAt).toLocaleString()}</td>
                        <td>{event.action}</td>
                        <td>{event.resource}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
      {error && <output className="form-error">{error}</output>}
    </>
  );
}
