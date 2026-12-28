import "server-only";
import { query } from "./db";

/**
 * Sales and money of a period. Profit counts goods when they are sold, at what they cost us;
 * paying a supplier for stock only moves cash. VAT belongs to the state, so it is never profit.
 */
export async function financeReport(from: string, to: string) {
  const [[sales], [cash], [debt], expenses, customers, goods] = await Promise.all([
    query(
      `SELECT count(*) AS invoices, coalesce(sum(x.net), 0) AS net, coalesce(sum(x.vat), 0) AS vat, coalesce(sum(x.total), 0) AS total,
              coalesce(sum(x.cost), 0) AS cost, coalesce(sum(x.uncosted), 0) AS uncosted
       FROM invoices i JOIN invoice_totals x ON x.id = i.id WHERE NOT i.voided AND i.date BETWEEN $1 AND $2`,
      [from, to],
    ),
    query(
      `SELECT coalesce(sum(amount) FILTER (WHERE invoice_id IS NOT NULL), 0) AS received,
              coalesce(sum(amount) FILTER (WHERE kind = 'income' AND invoice_id IS NULL), 0) AS other,
              coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0) AS spent,
              coalesce(sum(amount) FILTER (WHERE kind = 'purchase'), 0) AS bought
       FROM cash WHERE NOT voided AND date BETWEEN $1 AND $2`,
      [from, to],
    ),
    query(
      `SELECT (SELECT coalesce(sum(x.total), 0) FROM invoices i JOIN invoice_totals x ON x.id = i.id WHERE NOT i.voided AND i.date <= $1)
            - (SELECT coalesce(sum(amount), 0) FROM cash WHERE NOT voided AND invoice_id IS NOT NULL AND date <= $1) AS owed`,
      [to],
    ),
    query("SELECT category, sum(amount) AS amount FROM cash WHERE kind = 'expense' AND NOT voided AND date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC", [from, to]),
    query(
      `SELECT c.id, c.name, sum(x.total) AS amount FROM invoices i JOIN invoice_totals x ON x.id = i.id LEFT JOIN customers c ON c.id = i.customer_id
       WHERE NOT i.voided AND i.date BETWEEN $1 AND $2 GROUP BY c.id ORDER BY 3 DESC LIMIT 50`,
      [from, to],
    ),
    query(
      `SELECT m.id, m.name, m.unit, -sum(v.delta) AS qty, sum(round(-v.delta * v.unit_price, 2)) AS amount
       FROM movements v JOIN materials m ON m.id = v.material_id
       WHERE v.invoice_id IS NOT NULL AND NOT v.voided AND v.date BETWEEN $1 AND $2 GROUP BY m.id ORDER BY 5 DESC LIMIT 50`,
      [from, to],
    ),
  ]);
  const gross = sales.net - sales.cost;
  const profit = gross + cash.other - cash.spent;
  const balance = cash.received + cash.other - cash.spent - cash.bought;

  type Line = { label: string; amount: number; strong?: boolean; adminOnly?: boolean };
  const lines: Line[] = [
    { label: "ការលក់ (មិនរួម VAT)", amount: sales.net },
    { label: "អាករ VAT", amount: sales.vat },
    { label: "ថ្លៃដើមទំនិញលក់", amount: -sales.cost, adminOnly: true },
    { label: "ចំណេញដុល", amount: gross, strong: true, adminOnly: true },
    { label: "ចំណូលផ្សេងៗ", amount: cash.other },
    { label: "ចំណាយ", amount: -cash.spent },
    { label: "ចំណេញសុទ្ធ", amount: profit, strong: true, adminOnly: true },
    { label: "ប្រាក់ទទួលពីអតិថិជន", amount: cash.received },
    { label: "បង់ប្រាក់ទិញទំនិញ", amount: -cash.bought },
    { label: "សាច់ប្រាក់ចូល ដកចេញ", amount: balance, strong: true },
    { label: "អតិថិជននៅជំពាក់ចុងគ្រា", amount: debt.owed, strong: true },
  ];
  return {
    sales,
    cash,
    owed: debt.owed as number,
    profit,
    balance,
    expenses,
    customers,
    goods,
    /** The statement line by line. What goods cost, and so the profit, is for the manager only. */
    lines: (admin: boolean) => lines.filter((l) => admin || !l.adminOnly),
  };
}
