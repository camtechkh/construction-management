import { getT } from "@/lib/i18n";
export default async function Loading() {
  const t = await getT();
  return (
    <div role="status" aria-label={t("កំពុងបើក")} className="animate-pulse space-y-4">
      <div className="h-10 w-56 rounded bg-ink/10" />
      <div className="h-12 rounded bg-ink/8" />
      <div className="h-72 rounded-lg bg-ink/8" />
    </div>
  );
}
