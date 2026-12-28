import type { Tx } from "@/lib/prisma";

/**
 * The next number of a series, such as PO-2026-00001. The row stays locked until the
 * transaction ends: two people saving together get different numbers, and a save that
 * fails gives its number back.
 */
export async function nextNumber(tx: Tx, prefix: string, date?: Date) {
  const period = date ? String(date.getUTCFullYear()) : "ALL";
  const [row] = await tx.$queryRaw<{ current_number: number }[]>`
    INSERT INTO number_sequences (id, document_type, prefix, reset_period, current_number)
    VALUES (gen_random_uuid(), ${prefix}, ${prefix}, ${period}, 1)
    ON CONFLICT (document_type, reset_period) DO UPDATE SET current_number = number_sequences.current_number + 1
    RETURNING current_number`;
  return [prefix, ...(date ? [period] : []), String(row.current_number).padStart(5, "0")].join("-");
}

/** Codes typed by hand or imported may already use the next number, so skip those. */
export async function nextCode(tx: Tx, prefix: string, taken: (code: string) => Promise<unknown>) {
  for (;;) {
    const code = await nextNumber(tx, prefix);
    if (!(await taken(code))) return code;
  }
}
