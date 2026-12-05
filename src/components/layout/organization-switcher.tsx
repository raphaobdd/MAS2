"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

type Organization = { id: string; name: string; role: string };

export function OrganizationSwitcher() {
  const [items, setItems] = useState<Organization[]>([]);
  const [active, setActive] = useState("");
  const pt = useLocale() === "pt-BR";
  useEffect(() => {
    fetch("/api/organizations")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data) {
          setItems(data.organizations);
          setActive(data.activeOrganizationId ?? "");
        }
      })
      .catch(() => {});
  }, []);
  async function select(id: string) {
    const response = await fetch("/api/organizations/active", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: id }),
    });
    if (response.ok) window.location.href = "/";
  }
  return (
    <div className="org-switcher">
      <select
        aria-label={pt ? "Organização ativa" : "Active organization"}
        value={active}
        onChange={(event) => select(event.target.value)}
      >
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <Link
        href="/organizations"
        title={pt ? "Gerenciar organizações" : "Manage organizations"}
      >
        ↗
      </Link>
    </div>
  );
}
