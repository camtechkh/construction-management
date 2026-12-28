import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SetupForm } from "@/components/forms/login-form";
import { AuthCard } from "@/components/layout/auth-card";
import { Preferences } from "@/components/shared/preferences";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

/** The very first visit: makes the administrator. Closed for good once there is a user. */
export default async function SetupPage() {
  if (await prisma.user.count()) redirect("/login");
  return (
    <AuthCard settings={await getSettings()} title="setup.title" tools={<Preferences size={(await cookies()).get("size")?.value ?? "100"} />}>
      <SetupForm />
    </AuthCard>
  );
}
