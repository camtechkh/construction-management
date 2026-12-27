import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { createRecord } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { fieldsForNew } from "@/lib/fields";

export const metadata: Metadata = { title: "បន្ថែមសម្ភារៈ" };

export default async function New() {
  await requireUser();
  return (
    <>
      <PageHeader title="បន្ថែមសម្ភារៈ" sub="បញ្ចូលព័ត៌មានសម្ភារៈសិន រួចកត់ត្រាចំនួនក្នុង «ទទួលចូល»។" />
      <div className="card">
        <ActionForm action={createRecord.bind(null, "material")} submit="រក្សាទុក">
          <Fields fields={fieldsForNew("material")} />
        </ActionForm>
      </div>
    </>
  );
}
