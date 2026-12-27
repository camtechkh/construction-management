"use client";

import { useSearchParams } from "next/navigation";

export function Flash() {
  const params = useSearchParams();
  const message = params.has("sent")
    ? "បានផ្ញើសំណើហើយ។ សូមរង់ចាំអ្នកគ្រប់គ្រងឃ្លាំងអនុម័ត។"
    : params.has("saved")
      ? "បានរក្សាទុកហើយ។"
      : null;
  return message && <p role="status" className="mb-4 rounded-md bg-ok/10 px-4 py-2 text-ok">{message}</p>;
}
