"use client";
import * as Icons from "@phosphor-icons/react";
import { Command } from "cmdk";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { OrganizationSwitcher } from "@/components/layout/organization-switcher";
import { Logo } from "@/components/shared/logo";

const routes = [
  { key: "overview", href: "/", icon: Icons.SquaresFour },
  { key: "assets", href: "/assets", icon: Icons.Cube },
  { key: "assessments", href: "/assessments", icon: Icons.Scan },
  { key: "agents", href: "/agents", icon: Icons.Robot },
  { key: "findings", href: "/findings", icon: Icons.ShieldWarning },
  { key: "evidence", href: "/evidence", icon: Icons.Fingerprint },
  { key: "reports", href: "/reports", icon: Icons.FileText },
  { key: "connectors", href: "/connectors", icon: Icons.PlugsConnected },
  { key: "settings", href: "/settings", icon: Icons.GearSix },
] as const;

function Sidebar({
  collapsed,
  setCollapsed,
  close,
}: {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  close?: () => void;
}) {
  const pathname = usePathname();
  const t = useTranslations();
  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <Link className="brand" href="/" onClick={close}>
        <Logo />
        <span className="brand-text">
          MAS <span style={{ color: "var(--primary)" }}>2.0</span>
          <small> / SECURITY</small>
        </span>
      </Link>
      <nav aria-label="Main navigation">
        {routes.map(({ key, href, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            onClick={close}
            title={t(`nav.${key}`)}
            className={`nav-link ${pathname === href ? "active" : ""}`}
          >
            <Icon size={19} weight={pathname === href ? "fill" : "regular"} />
            <span className="nav-text">{t(`nav.${key}`)}</span>
          </Link>
        ))}
      </nav>
      <div className="side-bottom">
        <button
          type="button"
          className="collapse"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <Icons.SidebarSimple size={18} />
          <span>{collapsed ? "" : t("common.version")}</span>
        </button>
        <div className="version">MAS 2.0 · PREVIEW</div>
      </div>
    </aside>
  );
}

export function AppShell({
  children,
  operational,
}: {
  children: React.ReactNode;
  operational: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [command, setCommand] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    setMounted(true);
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommand((v) => !v);
      }
      if (e.key === "Escape") {
        setCommand(false);
        setNotifications(false);
        setMobile(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const current =
    pathname === "/organizations"
      ? "settings"
      : (routes.find((r) => r.href === pathname)?.key ?? "overview");
  const changeLocale = (value: string) => {
    document.cookie = `mas-locale=${value};path=/;max-age=31536000;samesite=lax`;
    router.refresh();
  };
  if (
    ["/login", "/register", "/logout", "/onboarding", "/invite"].includes(
      pathname,
    )
  )
    return <div className="auth-shell">{children}</div>;
  return (
    <div className="app">
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      {mobile && (
        <div className="mobile-sheet" onClick={() => setMobile(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <Sidebar
              collapsed={false}
              setCollapsed={() => {}}
              close={() => setMobile(false)}
            />
          </div>
        </div>
      )}
      <div className="main-area">
        <header className="topbar">
          <div className="top-left">
            <button
              type="button"
              className="icon-button mobile-menu"
              aria-label="Open menu"
              onClick={() => setMobile(true)}
            >
              <Icons.List size={22} />
            </button>
            <div className="breadcrumb">
              MAS 2.0&nbsp; / &nbsp;<strong>{t(`nav.${current}`)}</strong>
            </div>
            <button
              type="button"
              className="search-trigger"
              onClick={() => setCommand(true)}
            >
              <Icons.MagnifyingGlass size={15} />
              <span>{t("common.search")}</span>
              <span className="kbd">Ctrl K</span>
            </button>
          </div>
          <div className="top-actions">
            {operational ? (
              <OrganizationSwitcher />
            ) : (
              <button
                type="button"
                className="org-button"
                title={t("common.organization")}
              >
                <Icons.Buildings size={17} />
                <span>{t("common.organization")}</span>
              </button>
            )}
            <span className="divider" />
            <button
              type="button"
              className="icon-button"
              title={t("common.notifications")}
              aria-label={t("common.notifications")}
              onClick={() => setNotifications((v) => !v)}
            >
              <Icons.Bell size={19} />
            </button>
            {notifications && (
              <div className="popover">
                <h3>{t("common.notifications")}</h3>
                <p>{t("common.notificationBody")}</p>
              </div>
            )}
            <select
              className="select-control"
              aria-label={t("common.language")}
              value={locale}
              onChange={(e) => changeLocale(e.target.value)}
            >
              <option value="en">EN</option>
              <option value="pt-BR">PT</option>
            </select>
            <button
              type="button"
              className="icon-button"
              title={t("common.theme")}
              aria-label={t("common.theme")}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {mounted && theme === "light" ? (
                <Icons.Sun size={19} />
              ) : (
                <Icons.Moon size={19} />
              )}
            </button>
            <span className="divider" />
            <Link
              href={operational ? "/logout" : "/settings"}
              className="user-button"
              title={operational ? "Logout" : t("common.user")}
            >
              <span className="avatar">AM</span>
              <span>{operational ? "Logout" : t("common.user")}</span>
            </Link>
          </div>
        </header>
        {!operational && (
          <div className="demo-banner">
            ◆ &nbsp; {t("common.demo")} &nbsp; ◆
          </div>
        )}
        <main className="content">{children}</main>
      </div>
      {command && (
        <div className="dialog-overlay" onMouseDown={() => setCommand(false)}>
          <div
            className="command-dialog"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Command>
              <Command.Input autoFocus placeholder={t("common.search")} />
              <Command.List className="command-list">
                <Command.Empty className="empty-state">
                  {t("common.empty")}
                </Command.Empty>
                {routes.map(({ key, href, icon: Icon }) => (
                  <Command.Item
                    key={key}
                    className="command-item"
                    onSelect={() => {
                      router.push(href);
                      setCommand(false);
                    }}
                  >
                    <Icon size={17} />
                    {t(`nav.${key}`)}
                  </Command.Item>
                ))}
              </Command.List>
            </Command>
          </div>
        </div>
      )}
    </div>
  );
}
