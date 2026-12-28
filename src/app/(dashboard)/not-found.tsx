import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getT } from "@/lib/i18n";

export default async function NotFound() {
  const t = await getT();
  return <div className="mx-auto max-w-md py-20 text-center"><h1 className="text-xl font-semibold">{t("notFound.title")}</h1><p className="mt-2 mb-5 text-muted-foreground">{t("notFound.text")}</p><Button asChild className="h-10"><Link href="/dashboard">{t("nav.dashboard")}</Link></Button></div>;
}
