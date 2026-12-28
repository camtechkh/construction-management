import { NextResponse } from "next/server";
import { api, query } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { isUuid } from "@/lib/validations";
import { lookup } from "@/modules/lookups";
import type { LookupKey } from "@/types/defs";

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  return api(async () => {
    const user = await requireUser("dashboard.view");
    const q = query(request);
    const { key } = await params;
    return NextResponse.json(await lookup(key as LookupKey, (q.q ?? "").trim().slice(0, 100), user, await getT(), isUuid(q.id) ? q.id : undefined));
  });
}
