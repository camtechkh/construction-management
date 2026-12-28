import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/validations";

/** Marks a notification as read and goes on to what it is about. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const [user, { id }] = [await currentUser(), await params];
  const n = user && isUuid(id) ? await prisma.notification.findFirst({ where: { id, userId: user.id } }) : null;
  if (n && !n.readAt) await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  return NextResponse.redirect(new URL(n?.link ?? "/notifications", request.url));
}
