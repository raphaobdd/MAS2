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
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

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

function MarsSidebar() {
  const pathname = usePathname();
  const t = useTranslations();
  return (
    <Sidebar collapsible="icon" className="mars-sidebar">
      <SidebarHeader>
        <Link className="brand" href="/" aria-label="MARS overview">
          <Logo />
          <span className="brand-text">
            MARS<small>INTELLIGENT SECURITY OPERATIONS</small>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <div className="mars-nav-label">{t("common.version")}</div>
        <SidebarMenu className="mars-nav">
          {routes.map(({ key, href, icon: Icon }) => (
            <SidebarMenuItem key={key}>
              <SidebarMenuButton
                asChild
                isActive={pathname === href}
                tooltip={t(`nav.${key}`)}
              >
                <Link href={href}>
                  <Icon
                    size={19}
                    weight={pathname === href ? "fill" : "regular"}
                  />
                  <span>{t(`nav.${key}`)}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <div className="mars-sidebar-foot">MARS / SECURITY OPERATIONS</div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell({
  children,
  operational,
}: {
  children: React.ReactNode;
  operational: boolean;
}) {
  const [command, setCommand] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommand((value) => !value);
      }
      if (event.key === "Escape") {
        setCommand(false);
        setNotifications(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const current =
    pathname === "/organizations"
      ? "settings"
      : (routes.find((route) => route.href === pathname)?.key ?? "overview");
  const changeLocale = (value: string) => {
    document.cookie = `mas-locale=${value};path=/;max-age=31536000;samesite=lax`;
    router.refresh();
  };
  if (
    ["/login", "/register", "/logout", "/onboarding", "/invite"].includes(
      pathname,
    )
  ) {
    return <div className="auth-shell">{children}</div>;
  }
  return (
    <SidebarProvider className="mars-app">
      <MarsSidebar />
      <SidebarInset className="main-area">
        <header className="topbar">
          <div className="top-left">
            <SidebarTrigger
              aria-label={ptLabel(
                locale,
                "Abrir ou fechar navegação",
                "Toggle navigation",
              )}
            />
            <div className="breadcrumb">
              MARS&nbsp; / &nbsp;<strong>{t(`nav.${current}`)}</strong>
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
              <span className="org-button">
                <Icons.Buildings size={17} />
                {t("common.organization")}
              </span>
            )}
            <span className="divider" />
            <button
              type="button"
              className="icon-button"
              aria-label={t("common.notifications")}
              onClick={() => setNotifications(true)}
            >
              <Icons.Bell size={19} />
            </button>
            <select
              className="select-control"
              aria-label={t("common.language")}
              value={locale}
              onChange={(event) => changeLocale(event.target.value)}
            >
              <option value="en">EN</option>
              <option value="pt-BR">PT</option>
            </select>
            <button
              type="button"
              className="icon-button"
              aria-label={t("common.theme")}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {mounted && theme === "light" ? (
                <Icons.Sun size={19} />
              ) : (
                <Icons.Moon size={19} />
              )}
            </button>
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
        <div className="content">{children}</div>
      </SidebarInset>
      <Sheet open={notifications} onOpenChange={setNotifications}>
        <SheetContent side="right">
          <SheetTitle>{t("common.notifications")}</SheetTitle>
          <p className="text-sm text-muted-foreground">
            {t("common.notificationBody")}
          </p>
        </SheetContent>
      </Sheet>
      {command && (
        <div className="dialog-overlay" onMouseDown={() => setCommand(false)}>
          <div
            className="command-dialog"
            onMouseDown={(event) => event.stopPropagation()}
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
    </SidebarProvider>
  );
}

function ptLabel(locale: string, pt: string, en: string) {
  return locale === "pt-BR" ? pt : en;
}
