import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { LogoUpload } from "@/components/logo-upload";
import { PageHeader } from "@/components/ui";
import { saveBusiness } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { getBusiness } from "@/lib/business";

export const metadata: Metadata = { title: "អាជីវកម្ម និង Logo" };

export default async function BusinessPage() {
  await requireAdmin();
  const b = await getBusiness();
  return (
    <>
      <PageHeader title="អាជីវកម្ម និង Logo" sub="បង្ហាញលើម៉ឺនុយ ទំព័រចូលគណនី និងគ្រប់ឯកសារដែលទាញចេញ។" />
      <div className="max-w-2xl space-y-6">
        <section className="card">
          <h2 className="mb-3">Logo</h2>
          <LogoUpload logo={b.logo} />
        </section>
        <section className="card">
          <h2 className="mb-3">ព័ត៌មានអាជីវកម្ម</h2>
          <ActionForm action={saveBusiness} submit="រក្សាទុក">
            <div>
              <label className="label" htmlFor="business_name">ឈ្មោះអាជីវកម្ម <span className="text-bad">*</span></label>
              <input id="business_name" name="business_name" required maxLength={120} defaultValue={b.name} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="address">អាសយដ្ឋាន</label>
              <input id="address" name="address" maxLength={300} defaultValue={b.address ?? ""} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="phone">លេខទូរស័ព្ទ</label>
              <input id="phone" name="phone" maxLength={100} defaultValue={b.phone ?? ""} className="input" />
            </div>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
