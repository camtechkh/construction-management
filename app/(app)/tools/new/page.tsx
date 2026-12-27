import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { createRecord } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { fieldsForNew } from "@/lib/fields";

export const metadata: Metadata = { title: "បន្ថែមគ្រឿងម៉ូទ័រ" };

export default async function New() {
  await requireUser();
  return (
    <>
      <PageHeader title="បន្ថែមគ្រឿងម៉ូទ័រ" sub="គ្រឿងម៉ូទ័រមួយ មានលេខកូដសម្គាល់មួយផ្ទាល់ខ្លួន។" />
      <div className="card">
        <ActionForm action={createRecord.bind(null, "tool")} submit="រក្សាទុក">
          <Fields fields={fieldsForNew("tool")} />
        </ActionForm>
      </div>
    </>
  );
}
