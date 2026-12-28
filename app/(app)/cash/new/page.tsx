import { randomUUID } from "node:crypto";
import { Wallet } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { saveCash } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { fieldsFor } from "@/lib/fields";
import { today } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("ចំណូល ចំណាយ");

const KINDS = {
  income: ["កត់ត្រាចំណូល", "សម្រាប់ចំណូលផ្សេងៗ។ ប្រាក់ពីការលក់ សូមកត់ត្រាក្នុងវិក្កយបត្រ។"],
  expense: ["កត់ត្រាចំណាយ", "ប្រាក់ខែ ដឹកជញ្ជូន ជួល និងចំណាយផ្សេងៗ។"],
  purchase: ["បង់ប្រាក់ទិញទំនិញ", "បង់ឱ្យអ្នកផ្គត់ផ្គង់។ វាមិនកាត់ចំណេញទេ ព្រោះថ្លៃដើមត្រូវគិតនៅពេលលក់ទំនិញ។"],
} as const;

export default async function NewCash({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params } = await readSearch(searchParams, ["kind"]);
  const kind = params.kind === "income" || params.kind === "purchase" ? params.kind : "expense";
  const [title, sub] = KINDS[kind];
  return (
    <>
      <PageHeader icon={Wallet} title={t(title)} sub={t(sub)} />
      <div className="card">
        <ActionForm key={kind} action={saveCash.bind(null, kind, null)} submit={t("រក្សាទុក")}>
          <input type="hidden" name="slip_id" value={randomUUID()} />
          <Fields fields={fieldsFor("cash")} values={{ date: today(), method: "cash", category: kind === "purchase" ? t("ទិញទំនិញ") : null }} />
        </ActionForm>
      </div>
    </>
  );
}
