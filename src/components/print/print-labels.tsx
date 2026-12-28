"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** QR labels for the machines that the filters show. */
export function PrintLabels({ icon, label }: { icon: ReactNode; label: string }) {
  return <Button asChild variant="outline" className="h-10"><Link href={`/print/qr?${useSearchParams()}`}>{icon} {label}</Link></Button>;
}
