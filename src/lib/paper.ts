import "server-only";
import { formatDateTime } from "./utils";
import { getSettings } from "./settings";
import type { T } from "./translate";
import type { Company } from "@/types/paper";

/** The heading of every printed page. */
export async function letterhead(t: T): Promise<{ company: Company; printedAt: string }> {
  const s = await getSettings();
  const names = { nameKh: s.companyNameKh, nameEn: s.companyNameEn };
  const name = t.nameOf(names);
  return {
    company: { name, second: [s.companyNameKh, s.companyNameEn].find((n) => n && n !== name) ?? "", address: s.companyAddress, contact: [s.companyPhone, s.companyEmail].filter(Boolean).join(" | "), taxNumber: s.companyTaxNumber, logo: s.companyLogoId ? `/api/files/${s.companyLogoId}` : undefined },
    printedAt: formatDateTime(new Date()),
  };
}
export const goOf = (v?: string) => (v === "pdf" || v === "image" ? v : undefined);
