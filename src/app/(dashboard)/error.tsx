"use client";

import { useEffect } from "react";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return <div className="mx-auto max-w-md py-20 text-center"><h1 className="text-xl font-semibold">{t("error.title")}</h1><p className="mt-2 mb-5 text-muted-foreground">{t("err.UNEXPECTED")}</p><Button className="h-10" onClick={reset}>{t("tryAgain")}</Button></div>;
}
