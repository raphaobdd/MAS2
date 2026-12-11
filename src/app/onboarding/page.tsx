"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState } from "react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

export default function OnboardingPage() {
  const pt = useLocale() === "pt-BR";
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function create(form: FormData) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/organizations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        description: form.get("description"),
      }),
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
  if (isPending)
    return (
      <div className="auth-card panel">{pt ? "Carregando…" : "Loading…"}</div>
    );
  if (!session)
    return (
      <div className="auth-card panel">
        <h1>{pt ? "Entre para continuar" : "Sign in to continue"}</h1>
        <Link className="primary-btn" href="/login">
          {pt ? "Entrar" : "Sign in"}
        </Link>
      </div>
    );
  return (
    <div className="auth-card panel">
      <Link href="/" className="auth-brand">
        <Logo />
        <strong>MARS</strong>
      </Link>
      <span className="eyebrow">INTELLIGENT SECURITY OPERATIONS</span>
      <h1>{pt ? "Crie sua organização" : "Create your organization"}</h1>
      <p>
        {pt
          ? "Seus dados começarão em um espaço privado. Você poderá convidar a equipe depois."
          : "Your data starts in a private workspace. You can invite your team later."}
      </p>
      <form action={create} className="operational-form">
        <label htmlFor="org-name">
          {pt ? "Nome da organização" : "Organization name"}
          <Input
            id="org-name"
            name="name"
            required
            minLength={2}
            maxLength={100}
          />
        </label>
        <label htmlFor="org-description">
          {pt ? "Descrição" : "Description"}
          <Input id="org-description" name="description" maxLength={1000} />
        </label>
        {error && <output className="form-error">{error}</output>}
        <Button type="submit" disabled={busy}>
          {pt ? "Criar organização" : "Create organization"}
        </Button>
      </form>
      <div className="auth-footer">
        <Link href="/invite">
          {pt ? "Tenho um convite" : "I have an invitation"}
        </Link>
        <span> · </span>
        <Link href="/organizations">
          {pt ? "Minhas organizações" : "My organizations"}
        </Link>
      </div>
    </div>
  );
}
