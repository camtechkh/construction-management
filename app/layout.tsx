import type { Metadata } from "next";
import { cookies } from "next/headers";
import { fontPercent } from "@/lib/font-size";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ឃ្លាំងសំណង់", template: "%s | ឃ្លាំងសំណង់" },
  description: "ប្រព័ន្ធគ្រប់គ្រងឃ្លាំងសម្ភារៈ និងគ្រឿងម៉ូទ័រសំណង់",
  robots: { index: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const size = fontPercent((await cookies()).get("fs")?.value);
  return (
    <html lang="km" style={{ fontSize: `${size}%` }}>
      <body>{children}</body>
    </html>
  );
}
