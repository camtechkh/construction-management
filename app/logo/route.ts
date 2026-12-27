import { query } from "@/lib/db";

// Public on purpose: the logo also appears on the login page.
export async function GET() {
  const [row] = await query<{ logo: Buffer | null }>("SELECT logo FROM settings");
  if (!row?.logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.logo), {
    headers: {
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
      // The address carries a version number that changes with every upload.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
