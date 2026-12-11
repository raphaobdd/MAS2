"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState } from "react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

export function AuthForm({
  mode,
  next,
}: {
  mode: "login" | "register";
  next?: string;
}) {
  const pt = useLocale() === "pt-BR";
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(form: FormData) {
    setBusy(true);
    setError("");
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const result =
      mode === "register"
        ? await authClient.signUp.email({
            name: String(form.get("name")),
            email,
            password,
          })
        : await authClient.signIn.email({ email, password });
    setBusy(false);
    if (result.error) {
      setError(
        result.error.message ??
          (pt ? "Não foi possível entrar." : "Could not sign in."),
      );
      return;
    }
    const safeNext =
      next?.startsWith("/") &&
      !next.startsWith("//") &&
      !next.includes("\\") &&
      !/[\r\n]/.test(next)
        ? next
        : undefined;
    router.replace(safeNext ?? (mode === "register" ? "/onboarding" : "/"));
    router.refresh();
  }
  return (
    <div className="auth-card panel">
      <Link href="/" className="auth-brand">
        <Logo />
        <strong>MARS</strong>
      </Link>
      <span className="eyebrow">INTELLIGENT SECURITY OPERATIONS</span>
      <h1>
        {mode === "register"
          ? pt
            ? "Crie sua conta"
            : "Create your account"
          : pt
            ? "Bem-vindo de volta"
            : "Welcome back"}
      </h1>
      <p>
        {mode === "register"
          ? pt
            ? "Comece com uma organização privada para sua equipe."
            : "Start with a private organization for your team."
          : pt
            ? "Acesse o espaço seguro da sua organização."
            : "Access your organization's secure workspace."}
      </p>
      <form action={submit} className="operational-form">
        {mode === "register" && (
          <label htmlFor="auth-name">
            {pt ? "Nome" : "Name"}
            <Input
              id="auth-name"
              name="name"
              required
              maxLength={100}
              autoComplete="name"
            />
          </label>
        )}
        <label htmlFor="auth-email">
          Email
          <Input
            id="auth-email"
            name="email"
            type="email"
            required
            autoComplete="email"
          />
        </label>
        <label htmlFor="auth-password">
          {pt ? "Senha" : "Password"}
          <Input
            id="auth-password"
            name="password"
            type="password"
            minLength={8}
            required
            autoComplete={
              mode === "register" ? "new-password" : "current-password"
            }
          />
        </label>
        {error && <output className="form-error">{error}</output>}
        <Button type="submit" disabled={busy}>
          {busy
            ? pt
              ? "Aguarde…"
              : "Please wait…"
            : mode === "register"
              ? pt
                ? "Criar conta"
                : "Create account"
              : pt
                ? "Entrar"
                : "Sign in"}
        </Button>
      </form>
      <p className="auth-footer">
        {mode === "register"
          ? pt
            ? "Já tem conta?"
            : "Already have an account?"
          : pt
            ? "Novo no MARS?"
            : "New to MARS?"}{" "}
        <Link
          href={`${mode === "register" ? "/login" : "/register"}${next ? `?next=${encodeURIComponent(next)}` : ""}`}
        >
          {mode === "register"
            ? pt
              ? "Entrar"
              : "Sign in"
            : pt
              ? "Criar conta"
              : "Create account"}
        </Link>
      </p>
    </div>
  );
}
