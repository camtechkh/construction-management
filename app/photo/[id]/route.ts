import { getUser } from "@/lib/auth";
import { query } from "@/lib/db";

/** /photo/12 is the full picture, /photo/12?s=t the small one for lists. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getUser())) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return new Response(null, { status: 404 });
  const column = new URL(request.url).searchParams.get("s") === "t" ? "thumb" : "full_size";
  const [row] = await query<{ type: string; data: Buffer }>(`SELECT type, ${column} AS data FROM photos WHERE id = $1`, [id]);
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
