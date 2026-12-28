import { getT } from "./i18n";

/** An error whose message is written for the person using the app. Written in Khmer, translated by guard. */
export class UserError extends Error {
  values: (string | number)[];
  constructor(message: string, ...values: (string | number)[]) {
    super(message);
    this.values = values;
  }
}

const CONSTRAINTS: Record<string, string> = {
  stock_not_negative: "ស្តុកមិនគ្រប់គ្រាន់ទេ។ ចំនួនក្នុងស្តុកមិនអាចតិចជាង 0 បានទេ",
  invoices_slip: "ប័ណ្ណនេះបានរក្សាទុករួចហើយ",
  cash_slip: "ប័ណ្ណនេះបានរក្សាទុករួចហើយ",
  customers_code: "លេខកូដនេះមានរួចហើយ",
  invoice_dates: "ថ្ងៃត្រូវបង់ប្រាក់ មិនអាចមុនថ្ងៃចេញវិក្កយបត្របានទេ",
  invoice_vat: "អាករ VAT ត្រូវនៅចន្លោះ 0 ដល់ 100",
  invoices_customer_id_fkey: "រកមិនឃើញអតិថិជននេះ",
  movements_slip_id_material_id_key: "ប័ណ្ណនេះបានរក្សាទុករួចហើយ",
  materials_code: "លេខកូដនេះមានរួចហើយ",
  tools_code: "លេខកូដនេះមានរួចហើយ",
  projects_name: "ការដ្ឋានឈ្មោះនេះមានរួចហើយ",
  users_username: "ឈ្មោះគណនីនេះមានរួចហើយ",
  loans_one_open: "គ្រឿងម៉ូទ័រនេះកំពុងប្រើក្រៅឃ្លាំងរួចហើយ",
  loan_dates: "ថ្ងៃប្រគល់វិញ មិនអាចមុនថ្ងៃបើកចេញបានទេ",
  closings_period: "បញ្ជីសម្រាប់រយៈពេលនេះបានបិទរួចហើយ",
  material_photo: "រូបភាពមិនត្រឹមត្រូវ",
  tool_photo: "រូបភាពមិនត្រឹមត្រូវ",
  change_requests_one_pending: "ទិន្នន័យនេះមានសំណើសុំកែកំពុងរង់ចាំរួចហើយ",
};

export type ActionState = { error?: string };

/** Runs a mutation and turns expected failures into a message; anything else still throws. */
export async function guard(fn: () => Promise<void>): Promise<ActionState> {
  try {
    await fn();
    return {};
  } catch (error) {
    if (error instanceof UserError) {
      const t = await getT();
      return { error: t(error.message, ...error.values.map((v) => (typeof v === "string" ? t(v) : v))) };
    }
    const known = CONSTRAINTS[(error as { constraint?: string }).constraint ?? ""];
    if (known) return { error: (await getT())(known) };
    throw error;
  }
}
