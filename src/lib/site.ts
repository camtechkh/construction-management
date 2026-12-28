import "server-only";
import { headers } from "next/headers";

/** The address people reach the app at, for QR codes. Set NEXT_PUBLIC_APP_URL when it has its own domain. */
export async function siteUrl() {
  const set = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  if (set) return set;
  const h = await headers();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? h.get("host") ?? "localhost:3000";
  return `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}`;
}
