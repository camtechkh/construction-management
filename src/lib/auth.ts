import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { AppError } from "./errors";
import { hashPassword, verifyPassword } from "./password";
import { can, type Permission, type SessionUser } from "./permissions";
import { prisma } from "./prisma";

// Sessions live in the user_sessions table, so an administrator can end them at any time.
// The cookie holds a random token and the table only its keyed hash: a copy of the
// database is not enough to sign in.
const COOKIE = "cwms_session";
const DAYS = 14;
const MAX_FAILED = 5;
const LOCK_MINUTES = 10;

function hashToken(token: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters");
  return createHmac("sha256", secret).update(token).digest("hex");
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null;
}

let dummy: Promise<string> | undefined;

export async function signIn(username: string, password: string) {
  const user = await prisma.user.findUnique({ where: { username: username.trim().toLowerCase() } });
  if (user?.lockedUntil && user.lockedUntil > new Date()) throw new AppError("LOCKED", { minutes: LOCK_MINUTES });
  // Unknown names take as long as wrong passwords, so the answer does not reveal who exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? (await (dummy ??= hashPassword(randomBytes(9).toString("hex")))));
  const ip = await clientIp();
  if (!user || !ok || user.status !== "ACTIVE") {
    if (user) {
      const { failedLogins } = await prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });
      if (failedLogins >= MAX_FAILED)
        await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
      await prisma.auditLog.create({ data: { userId: user.id, action: "LOGIN_FAILED", entityType: "user", entityId: user.id, entityLabel: user.username, ipAddress: ip } });
    }
    throw new AppError("BAD_LOGIN");
  }
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  await prisma.$transaction([
    prisma.userSession.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } }),
    prisma.userSession.create({ data: { userId: user.id, sessionToken: hashToken(token), expiresAt } }),
    prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } }),
    prisma.auditLog.create({ data: { userId: user.id, action: "LOGIN", entityType: "user", entityId: user.id, entityLabel: user.username, ipAddress: ip } }),
  ]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_APP_URL?.startsWith("http://"), path: "/", expires: expiresAt });
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await prisma.userSession.deleteMany({ where: { sessionToken: hashToken(token) } });
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.userSession.findUnique({
    where: { sessionToken: hashToken(token) },
    include: { user: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") return null;
  const { user } = session;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role.name === "ADMIN" ? "ADMIN" : "STAFF",
    permissions: user.role.permissions.map((p) => p.permission.permissionKey as Permission),
  };
});

/** For pages: sends visitors to sign in, and users without the permission to the "not allowed" page. */
export async function requirePage(permission?: Permission, next?: string): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  if (permission && !can(user, permission)) redirect("/no-access");
  return user;
}

/** For server actions and API routes: throws instead of redirecting. */
export async function requireUser(permission?: Permission): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) throw new AppError("SIGNED_OUT");
  if (permission && !can(user, permission)) throw new AppError("FORBIDDEN");
  return user;
}
