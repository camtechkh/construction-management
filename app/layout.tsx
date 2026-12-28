import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LangProvider } from "@/components/i18n";
import { fontPercent } from "@/lib/font-size";
import { getLang, getT } from "@/lib/i18n";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const name = t("ឃ្លាំងសំណង់");
  return {
    title: { default: name, template: `%s | ${name}` },
    description: t("ប្រព័ន្ធគ្រប់គ្រងឃ្លាំងសម្ភារៈ និងគ្រឿងម៉ូទ័រសំណង់"),
    robots: { index: false },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const size = fontPercent((await cookies()).get("fs")?.value);
  return (
    <html lang={lang} style={{ fontSize: `${size}%` }}>
      <body>
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
