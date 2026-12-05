"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function InvitationForm({ token }: { token: string }) {
  const pt = useLocale() === "pt-BR";
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [value, setValue] = useState(token);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true);
    setError("");
    const response = await fetch("/api/invitations/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: value }),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(result.error ?? "Request failed");
      return;
    }
    router.replace("/");
    router.refresh();
  }
  return (
    <div className="auth-card panel">
      <span className="eyebrow">MAS 2.0 · INVITATION</span>
      <h1>{pt ? "Aceitar convite" : "Accept invitation"}</h1>
      <p>
        {pt
          ? "Entre com o email destinatário do convite. O link pode ser usado uma única vez e expira após sete dias."
          : "Sign in with the invited email. The link can be used once and expires after seven days."}
      </p>
      {isPending ? (
        <p>{pt ? "Carregando…" : "Loading…"}</p>
      ) : session ? (
        <>
          <p>{session.user.email}</p>
          <label htmlFor="invite-token">
            {pt ? "Código do convite" : "Invitation code"}
            <input
              id="invite-token"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          <Button type="button" disabled={busy || !value} onClick={accept}>
            {pt ? "Aceitar" : "Accept"}
          </Button>
        </>
      ) : (
        <>
          <Link
            className="primary-btn"
            href={`/login?next=${encodeURIComponent(`/invite?token=${value}`)}`}
          >
            {pt ? "Entrar" : "Sign in"}
          </Link>
          <p>
            <Link
              href={`/register?next=${encodeURIComponent(`/invite?token=${value}`)}`}
            >
              {pt ? "Criar conta" : "Create account"}
            </Link>
          </p>
        </>
      )}
      {error && <output className="form-error">{error}</output>}
    </div>
  );
}
