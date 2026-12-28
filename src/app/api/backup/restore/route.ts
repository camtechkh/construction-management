import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { clientIp, requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { MAX_FILE, storageReady } from "@/lib/storage";
import { backupNow, restore } from "@/services/backup.service";

export const maxDuration = 300;

/** Tests or restores a backup file from the administrator's own computer. */
export async function POST(request: Request) {
  return api(async () => {
    const user = await requireUser("backup.manage");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new AppError("NO_FILE");
    if (file.size > MAX_FILE) throw new AppError("FILE_TOO_BIG", { max: 4 });
    const test = form.get("test") !== "false";
    const by = { ...user, ip: await clientIp() };
    if (!test) {
      if (form.get("confirmation") !== "RESTORE") throw new AppError("TYPE_RESTORE");
      if (storageReady()) await backupNow("BEFORE_RESTORE", by);
    }
    return NextResponse.json({ ok: true, report: await restore(Buffer.from(await file.arrayBuffer()), by, test) });
  });
}
