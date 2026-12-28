import { notFound, redirect } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Where a QR label leads: sign in first, then the machine. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{20,64}$/.test(token)) notFound();
  await requirePage("inventory.view", `/q/${token}`);
  const code = await prisma.qrCode.findUnique({ where: { qrToken: token } });
  if (code?.entityType !== "equipment") notFound();
  redirect(`/equipment/${code.entityId}`);
}
