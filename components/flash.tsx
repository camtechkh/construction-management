"use client";

import { useT } from "@/components/i18n";
import { useSearchParams } from "next/navigation";

export function Flash() {
  const t = useT();
  const params = useSearchParams();
  const message = params.has("sent")
    ? t("បានផ្ញើសំណើហើយ។ សូមរង់ចាំអ្នកគ្រប់គ្រងឃ្លាំងអនុម័ត។")
    : params.has("saved")
      ? t("បានរក្សាទុកហើយ។")
      : null;
  return message && <p role="status" className="mb-4 rounded-md bg-ok/10 px-4 py-2 text-ok">{message}</p>;
}
