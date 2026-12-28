import type { Tx } from "./prisma";
import { prisma } from "./prisma";

export const DEFAULT_SETTINGS = {
  companyNameKh: "ក្រុមហ៊ុនសំណង់",
  companyNameEn: "Construction Company",
  companyAddress: "",
  companyPhone: "",
  companyEmail: "",
  companyTaxNumber: "",
  companyLogoId: "",
  /** An administrator may approve their own document, with a reason, and it is written down as an override. */
  allowAdminOverride: true,
  /** Everything dated on or before this day is locked ("" = nothing). */
  booksLockedUntil: "",
  usefulLifeMonths: 60,
  residualPercent: 0,
  sampleData: false,
  backupRetentionDays: 90,
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function getSettings(db: Tx | typeof prisma = prisma): Promise<Settings> {
  const rows = await db.systemSetting.findMany();
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.settingKey, r.settingValue])) } as Settings;
}

export async function setSettings(tx: Tx, values: Partial<Settings>) {
  for (const [settingKey, settingValue] of Object.entries(values))
    await tx.systemSetting.upsert({ where: { settingKey }, create: { settingKey, settingValue }, update: { settingValue } });
}
