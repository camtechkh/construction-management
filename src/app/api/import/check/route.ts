import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { getT } from "@/lib/i18n";
import { MAX_FILE } from "@/lib/storage";
import { checkImport, type ImportType } from "@/services/import.service";

export async function POST(request: Request) {
  return api(async () => {
    const user = await requireUser("import.use");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new AppError("NO_FILE");
    if (file.size > MAX_FILE) throw new AppError("FILE_TOO_BIG", { max: 4 });
    const job = await checkImport(String(form.get("type")) as ImportType, file.name, Buffer.from(await file.arrayBuffer()), user, await getT());
    return NextResponse.json({ ok: true, id: job.id });
  });
}
