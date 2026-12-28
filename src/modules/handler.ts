import type { Actor } from "@/services/audit.service";
import type { Tx } from "@/lib/prisma";

// Documents of every kind pass through one engine, so their fields are only known at run time.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = Record<string, any>;
export type Ctx = { tx: Tx; actor: Actor; approvedQty?: Record<string, string> };

/** What makes one kind of document different from another. */
export type Handler = {
  /** Checks a document being saved and works out its totals. Never trusts totals from the browser. */
  prepare?(c: Ctx, header: Doc, items: Doc[]): Promise<void>;
  /** After a new document is stored, still before approval. */
  created?(c: Ctx, doc: Doc): Promise<void>;
  /** Before it can go for approval. */
  submit?(c: Ctx, doc: Doc): Promise<void>;
  /** The effect on stock, machines and accounts. Runs once, on approval. */
  post?(c: Ctx, doc: Doc): Promise<void>;
  /** Undoes post(). */
  reverse?(c: Ctx, doc: Doc): Promise<void>;
  /** Withdrawn before approval, or an approved plan (order, reservation) called off. */
  cancel?(c: Ctx, doc: Doc): Promise<void>;
  /** Shown to the administrator in the approval list. */
  summary?(doc: Doc): string | null | undefined;
  amount?(doc: Doc): string | number | { toString(): string } | null | undefined;
  /** Relations needed by the functions above. */
  include?: Record<string, unknown>;
};
