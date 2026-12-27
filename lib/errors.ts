/** An error whose message is written for the person using the app. */
export class UserError extends Error {}

const CONSTRAINTS: Record<string, string> = {
  stock_not_negative: "ស្តុកមិនគ្រប់គ្រាន់ទេ។ ចំនួនក្នុងស្តុកមិនអាចតិចជាង 0 បានទេ",
  movements_slip_id_material_id_key: "ប័ណ្ណនេះបានរក្សាទុករួចហើយ",
  materials_code: "លេខកូដនេះមានរួចហើយ",
  tools_code: "លេខកូដនេះមានរួចហើយ",
  projects_name: "ការដ្ឋានឈ្មោះនេះមានរួចហើយ",
  users_username: "ឈ្មោះគណនីនេះមានរួចហើយ",
  loans_one_open: "គ្រឿងម៉ូទ័រនេះកំពុងប្រើក្រៅឃ្លាំងរួចហើយ",
  loan_dates: "ថ្ងៃប្រគល់វិញ មិនអាចមុនថ្ងៃបើកចេញបានទេ",
  closings_period: "បញ្ជីសម្រាប់រយៈពេលនេះបានបិទរួចហើយ",
  change_requests_one_pending: "ទិន្នន័យនេះមានសំណើសុំកែកំពុងរង់ចាំរួចហើយ",
};

export type ActionState = { error?: string };

/** Runs a mutation and turns expected failures into a message; anything else still throws. */
export async function guard(fn: () => Promise<void>): Promise<ActionState> {
  try {
    await fn();
    return {};
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    const known = CONSTRAINTS[(error as { constraint?: string }).constraint ?? ""];
    if (known) return { error: known };
    throw error;
  }
}
