import { getT } from "@/lib/i18n";
import Link from "@/components/link";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="card">
      <h1>{t("រកមិនឃើញទំព័រនេះ")}</h1>
      <p className="my-3">{t("ទិន្នន័យនេះប្រហែលជាត្រូវបានលុប។")}</p>
      <Link className="btn" href="/">{t("ត្រឡប់ទៅទំព័រដើម")}</Link>
    </div>
  );
}
