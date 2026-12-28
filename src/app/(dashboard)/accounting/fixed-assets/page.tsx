import { listPage } from "@/components/shared/pages";

export default listPage("fixedAssets", { path: "/accounting/fixed-assets", before: ({ t }) => <p className="mb-3 text-muted-foreground">{t("hint.fixedAssets")}</p> });
