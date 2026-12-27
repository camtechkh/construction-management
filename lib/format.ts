const TZ = "Asia/Phnom_Penh";

export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

export const num = (n: number | null | undefined, digits = 3) =>
  n == null ? "–" : n.toLocaleString("en-US", { maximumFractionDigits: digits });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 2026-12-27 becomes 27-Dec-2026. */
export const day = (d: string | null | undefined) => {
  if (!d) return "–";
  const [y, m, dd] = d.split("-");
  return `${dd}-${MONTHS[Number(m) - 1]}-${y}`;
};

export const time = (d: Date) =>
  `${day(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d))} ${new Intl.DateTimeFormat("en-GB", { timeZone: TZ, timeStyle: "short" }).format(d)}`;

export const TOOL_STATUS: Record<string, { label: string; tone: Tone }> = {
  available: { label: "នៅក្នុងឃ្លាំង", tone: "ok" },
  out: { label: "កំពុងប្រើក្រៅឃ្លាំង", tone: "info" },
  repair: { label: "កំពុងជួសជុល", tone: "warn" },
  lost: { label: "បាត់ / ឈប់ប្រើ", tone: "bad" },
};

export const CONDITION: Record<string, string> = { good: "ល្អ", damaged: "ខូច ត្រូវជួសជុល", lost: "បាត់" };

export const MOVEMENT_TYPE: Record<string, { label: string; tone: Tone }> = {
  in: { label: "ទទួលចូល", tone: "ok" },
  out: { label: "បើកចេញ", tone: "info" },
  adjust: { label: "កែតាមការរាប់", tone: "warn" },
};

export const REQUEST_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "រង់ចាំអនុម័ត", tone: "warn" },
  approved: { label: "បានអនុម័ត", tone: "ok" },
  rejected: { label: "បានបដិសេធ", tone: "bad" },
  cancelled: { label: "បានបោះបង់", tone: "muted" },
};

export const REQUEST_ACTION: Record<string, string> = {
  update: "កែប្រែ",
  delete: "លុប",
  undo_return: "លុបការប្រគល់វិញ",
};

export const ROLE: Record<string, string> = { admin: "អ្នកគ្រប់គ្រងឃ្លាំង (Admin)", staff: "អ្នកត្រួតពិនិត្យឃ្លាំង (Staff)" };

export type Tone = "ok" | "info" | "warn" | "bad" | "muted";
