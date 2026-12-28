export type Params = Record<string, string | number>;

/** A problem the user can understand and fix. `code` is the translation key after "err.". */
export class AppError extends Error {
  constructor(
    public code: string,
    public params: Params = {},
    public field?: string,
  ) {
    super(code);
  }
}

export type ActionError = { ok: false; code: string; params?: Params; field?: string };
export type ActionResult<T = unknown> = ({ ok: true } & T) | ActionError;

/** Turns any failure into something safe to show: database details never reach the browser. */
export function toActionError(e: unknown): ActionError {
  if (e instanceof AppError) return { ok: false, code: e.code, params: e.params, field: e.field };
  const err = e as { code?: string; message?: string; digest?: string };
  // redirect() and notFound() work by throwing.
  if (typeof err?.digest === "string" && err.digest.startsWith("NEXT_")) throw e;
  const text = String(err?.message ?? "");
  if (text.includes("JOURNAL_POSTED")) return { ok: false, code: "JOURNAL_POSTED" };
  if (text.includes("JOURNAL_UNBALANCED")) return { ok: false, code: "JOURNAL_UNBALANCED" };
  if (err?.code === "P2002") return { ok: false, code: "DUPLICATE" };
  if (err?.code === "P2003" || err?.code === "P2014" || text.includes("violates foreign key") || text.includes("RESTRICT")) return { ok: false, code: "IN_USE" };
  if (text.includes("violates check constraint")) return { ok: false, code: "INVALID_AMOUNT" };
  console.error(e);
  return { ok: false, code: "UNEXPECTED" };
}

/** What an action answers when the server could not be reached. */
export const offline = (): ActionError => ({ ok: false, code: "OFFLINE" });
