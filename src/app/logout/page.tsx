"use client";
import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";
export default function LogoutPage() {
  useEffect(() => {
    authClient.signOut().finally(() => {
      window.location.href = "/login";
    });
  }, []);
  return <div className="auth-card panel">Signing out…</div>;
}
