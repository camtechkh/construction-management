import { readFile } from "node:fs/promises";
import path from "node:path";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { readStored } from "@/lib/storage";
import { isUuid } from "@/lib/validations";
import { DOCS } from "@/modules/documents";
import { MASTERS } from "@/modules/masters";

const viewOf = (type: string | null): Permission => (type && Object.hasOwn(DOCS, type) ? DOCS[type as "EXPENSE"].view : type && Object.hasOwn(MASTERS, type) ? MASTERS[type as "material"].view : "dashboard.view");

/** Files are private: they are read here, by people who may see the record they belong to. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const { id } = await params;
    const user = await requireUser();
    const a = isUuid(id) ? await prisma.attachment.findUnique({ where: { id } }) : null;
    if (!a) throw new AppError("NOT_FOUND");
    if (a.entityType !== "company" && (a.entityId ? !can(user, viewOf(a.entityType)) : a.uploadedById !== user.id && user.role !== "ADMIN")) throw new AppError("FORBIDDEN");
    const sample = a.storageKey.match(/^static:(\w+\.svg):/);
    const data = sample ? await readFile(path.join(process.cwd(), "public", "images", "sample", sample[1])).catch(() => null) : await readStored(a.storageKey);
    if (!data) throw new AppError("NOT_FOUND");
    const inline = a.mimeType.startsWith("image/") || a.mimeType === "application/pdf";
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": a.mimeType, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(a.fileName)}`, "Cache-Control": "private, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff", ...(a.mimeType !== "application/pdf" && { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }),
      },
    });
  });
}
