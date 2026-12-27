import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { login } from "@/lib/actions";
import { getUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { query } from "@/lib/db";

export const metadata: Metadata = { title: "ចូលគណនី" };
export const dynamic = "force-dynamic";

async function setupProblem() {
  if (!process.env.DATABASE_URL)
    return "មិនទាន់ភ្ជាប់ Database ទេ។ សូមភ្ជាប់ Neon ក្នុងផ្ទាំង Storage របស់ Vercel រួចចុច Redeploy។";
  try {
    const [{ n }] = await query("SELECT count(*) AS n FROM users");
    return n
      ? null
      : "មិនទាន់មានគណនី Admin ទេ។ សូមដាក់ ADMIN_PASSWORD (យ៉ាងតិច 8 តួ) ក្នុង Environment Variables របស់ Vercel រួចចុច Redeploy។";
  } catch (error) {
    if ((error as { code?: string }).code !== "42P01") throw error; // 42P01: tables not created yet
    return "Database មិនទាន់មានតារាងទេ។ សូមចុច Redeploy ក្នុង Vercel។";
  }
}

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  const problem = await setupProblem();
  const business = problem ? null : await getBusiness();
  return (
    <main className="grid min-h-dvh place-items-center bg-frame p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {business?.logo && <img src={business.logo} alt="" className="mb-3 h-20 object-contain" />}
        <h1>{business?.name ?? "ឃ្លាំងសំណង់"}</h1>
        <p className="mb-5 text-soft">គ្រប់គ្រងសម្ភារៈ និងគ្រឿងម៉ូទ័រ</p>
        {problem ? (
          <p role="alert" className="rounded-md bg-warn/12 p-3 text-warn">{problem}</p>
        ) : (
          <ActionForm action={login} submit="ចូលប្រើ" submitClass="btn btn-main w-full">
            <div>
              <label className="label" htmlFor="username">ឈ្មោះគណនី</label>
              <input id="username" name="username" required autoComplete="username" autoCapitalize="none" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="password">ពាក្យសម្ងាត់</label>
              <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
            </div>
          </ActionForm>
        )}
      </div>
    </main>
  );
}
