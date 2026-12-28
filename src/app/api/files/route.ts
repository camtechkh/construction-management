import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { MAX_FILE, saveFile, sniff } from "@/lib/storage";

/** Takes one file. It belongs to nothing until the record it was chosen for is saved. */
export async function POST(request: Request) {
  return api(async () => {
    const user = await requireUser("attachment.upload");
    const file = (await request.formData()).get("file");
    if (!(file instanceof File) || !file.size) throw new AppError("NO_FILE");
    if (file.size > MAX_FILE) throw new AppError("FILE_TOO_BIG", { max: 4 });
    const data = Buffer.from(await file.arrayBuffer());
    const mimeType = sniff(data, file.name);
    if (!mimeType) throw new AppError("FILE_TYPE");
    const id = randomUUID();
    const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "application/vnd.ms-excel": "xls" }[mimeType] ?? "xlsx";
    const storageKey = `attachments/${id}.${ext}`;
    const fileUrl = await saveFile(storageKey, data, mimeType);
    const a = await prisma.attachment.create({ data: { id, fileName: file.name.replace(/[\r\n"\\/]/g, " ").slice(0, 150), storageKey, fileUrl, mimeType, fileSize: data.length, uploadedById: user.id } });
    return NextResponse.json({ ok: true, id: a.id, fileName: a.fileName, mimeType, fileSize: a.fileSize });
  });
}
