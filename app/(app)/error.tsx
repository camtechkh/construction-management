"use client";

import { useT } from "@/components/i18n";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useT();
  return (
    <div className="card">
      <h1>{t("មានបញ្ហាក្នុងប្រព័ន្ធ")}</h1>
      <p className="my-3">{t("ទិន្នន័យចុងក្រោយអាចមិនទាន់បានរក្សាទុក។ សូមពិនិត្យបញ្ជី មុនបញ្ចូលម្ដងទៀត។")}</p>
      <button className="btn" onClick={reset}>{t("សាកម្ដងទៀត")}</button>
    </div>
  );
}
