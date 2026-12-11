import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { ThemeProvider } from "next-themes";
import { AppShell } from "@/components/layout/app-shell";
import { defaultLocale, type Locale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "MARS | Intelligent Security Operations",
  description:
    "Multi-Agent Reconnaissance & Security. Security beyond the surface.",
};
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const value = (await cookies()).get("mas-locale")?.value;
  const locale: Locale = value === "pt-BR" ? "pt-BR" : defaultLocale;
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return (
    <html lang={locale} suppressHydrationWarning>
      <body className={GeistSans.className}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
            <AppShell operational={!!process.env.DATABASE_URL}>
              {children}
            </AppShell>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
