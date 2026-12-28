import { notFound, redirect } from "next/navigation";
import { DocumentView } from "@/components/shared/document-view";
import { idOf } from "@/components/shared/record-page";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import type { DocKey } from "@/types/defs";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("edit_request.create");
  const [t, id] = [await getT(), await idOf(params)];
  const a = await prisma.approvalRequest.findUnique({ where: { id } });
  if (!a) notFound();
  if (a.referenceType === "EDIT_REQUEST") redirect(`/approvals/edit-requests/${a.referenceId}`);
  return <DocumentView type={a.referenceType as DocKey} id={a.referenceId} user={user} t={t} back={{ href: "/approvals?status=PENDING", label: t("nav.approvals") }} />;
}
