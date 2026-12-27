import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ឃ្លាំងសំណង់", template: "%s | ឃ្លាំងសំណង់" },
  description: "ប្រព័ន្ធគ្រប់គ្រងឃ្លាំងសម្ភារៈ និងគ្រឿងម៉ូទ័រសំណង់",
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="km">
      <body>{children}</body>
    </html>
  );
}
