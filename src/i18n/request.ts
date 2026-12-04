import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, type Locale } from "@/lib/i18n";
export default getRequestConfig(async () => {
  const value = (await cookies()).get("mas-locale")?.value;
  const locale: Locale = value === "pt-BR" ? "pt-BR" : defaultLocale;
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
