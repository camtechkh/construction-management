import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms/login-form";
import { AuthCard } from "@/components/layout/auth-card";
import { Preferences } from "@/components/shared/preferences";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await currentUser()) redirect("/dashboard");
  if (!(await prisma.user.count())) redirect("/setup");
  const { next } = await searchParams;
  // Only addresses inside this app, never another site.
  const target = next && /^\/[a-z]/i.test(next) ? next : "/dashboard";
  return (
    <AuthCard settings={await getSettings()} title="login.title" tools={<Preferences size={(await cookies()).get("size")?.value ?? "100"} />}>
      <LoginForm next={target} />
    </AuthCard>
  );
}
