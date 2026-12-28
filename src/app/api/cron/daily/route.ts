import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { nightlyBackup } from "@/services/backup.service";
import { dailyCheck } from "@/services/notification.service";
import { storageReady } from "@/lib/storage";

export const maxDuration = 300;

/** Called by Vercel every night with the secret in CRON_SECRET: daily reminders, then the automatic backup. */
export async function GET(request: Request) {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`);
  if (!process.env.CRON_SECRET || given.length !== wanted.length || !timingSafeEqual(given, wanted)) return new Response("Unauthorized", { status: 401 });
  await dailyCheck();
  if (!storageReady()) return NextResponse.json({ ok: true, backup: "no storage" });
  await nightlyBackup();
  return NextResponse.json({ ok: true });
}
