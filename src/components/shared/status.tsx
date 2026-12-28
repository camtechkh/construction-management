import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  ok: "border-[#a9d3bb] bg-[#e7f5ed] text-ok",
  wait: "border-[#e8c88f] bg-[#fdf3df] text-warn",
  bad: "border-[#e9b4b0] bg-[#fdecea] text-destructive",
  busy: "border-[#b5c9ec] bg-accent text-accent-foreground",
  off: "border-border bg-muted text-muted-foreground",
};
const TONE_OF: Record<string, keyof typeof TONES> = {
  ACTIVE: "ok", APPROVED: "ok", AVAILABLE: "ok", RECEIVED: "ok", FULFILLED: "ok", PAID: "ok", POSTED: "ok", RETURNED: "ok", COMPLETED: "ok", OPEN: "ok", P_ACTIVE: "ok", P_COMPLETED: "busy",
  PENDING: "wait", UNPAID: "wait", PARTIAL: "wait", UNDER_REPAIR: "wait", PARTIALLY_RECEIVED: "busy", PARTIALLY_ISSUED: "busy", IN_USE: "busy", RESERVED: "busy", P_PLANNING: "busy", P_ON_HOLD: "wait", RUNNING: "busy", VALIDATED: "wait",
  REJECTED: "bad", LOST: "bad", DAMAGED: "bad", OVERDUE: "bad", FAILED: "bad",
};

export function Status({ value, label }: { value: string; label: string }) {
  return <span className={cn("inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONES[TONE_OF[value] ?? "off"])}>{label}</span>;
}
