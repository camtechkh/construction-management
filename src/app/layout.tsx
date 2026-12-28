import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { I18n } from "@/components/shared/i18n";
import { Toaster } from "@/components/shared/toaster";
import { getLocale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = { title: "CWMS", description: "Construction Warehouse Management System", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f4b9c" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const size = (await cookies()).get("size")?.value ?? "100";
  return (
    <html lang={locale} style={{ fontSize: `${["90", "115", "130", "150"].includes(size) ? size : 100}%` }}>
      <body>
        <I18n locale={locale}>
          {children}
          <Toaster />
        </I18n>
      </body>
    </html>
  );
}
