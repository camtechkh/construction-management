import "server-only";
import { NextResponse } from "next/server";
import { toActionError } from "./errors";

const STATUS: Record<string, number> = { SIGNED_OUT: 401, FORBIDDEN: 403, NOT_FOUND: 404 };

/** Runs an API route and answers failures as JSON the interface can show in the user's language. */
export async function api(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    const error = toActionError(e);
    return NextResponse.json(error, { status: STATUS[error.code] ?? (error.code === "UNEXPECTED" ? 500 : 400) });
  }
}
export const query = (request: Request) => Object.fromEntries([...new URL(request.url).searchParams].filter(([, v]) => v)) as Record<string, string | undefined>;
