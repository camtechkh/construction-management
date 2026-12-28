import { api } from "@/lib/api";
import { clientIp, requireUser } from "@/lib/auth";
import { transaction } from "@/lib/prisma";
import { isUuid } from "@/lib/validations";
import { AppError } from "@/lib/errors";
import { audit } from "@/services/audit.service";
import { createBackupFile, readBackup } from "@/services/backup.service";

export const maxDuration = 300;

/** Downloads a stored backup, or with "now" makes a fresh one without storing it. The file is encrypted. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const user = await requireUser("backup.manage");
    const { id } = await params;
    if (id !== "now" && !isUuid(id)) throw new AppError("NOT_FOUND");
    const file = id === "now" ? { data: (await createBackupFile()).data, fileName: `cwms-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.cwmsbackup` } : await readBackup(id);
    const ip = await clientIp();
    await transaction((tx) => audit(tx, { ...user, ip }, { action: "EXPORT", entityType: "backup", entityId: id === "now" ? null : id, label: file.fileName }));
    return new Response(new Uint8Array(file.data), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${file.fileName}"`, "Cache-Control": "no-store" } });
  });
}
