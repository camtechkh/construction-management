"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { deleteMasterAction } from "@/modules/actions";
import type { MasterKey } from "@/types/defs";
import { MasterDialog } from "./master-dialog";

export function AddMaster({ master, parentId, initial, small }: { master: MasterKey; parentId?: string; initial?: Record<string, unknown>; small?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={small ? "" : "h-10"} size={small ? "sm" : "default"} variant={small ? "outline" : "default"} onClick={() => setOpen(true)}><Plus /> {t("addRecord", { name: `@master.${master}` })}</Button>
      {open && <MasterDialog master={master} parentId={parentId} initial={initial} open onOpenChange={setOpen} />}
    </>
  );
}

/** Edit and delete. Staff get the same buttons, but what they send is a request to the administrator. */
export function MasterActions({ master, id, name, initial, parentId, direct, canDelete = true, back, compact }: { master: MasterKey; id: string; name: string; initial: Record<string, unknown>; parentId?: string; direct: boolean; canDelete?: boolean; back?: string; compact?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const size = compact ? "icon-sm" : "default";
  return (
    <span className="inline-flex gap-1.5">
      <Button variant="outline" size={size} className={compact ? "" : "h-10"} aria-label={`${t(direct ? "edit" : "askEdit")} ${name}`} title={t(direct ? "edit" : "askEdit")} onClick={() => setOpen("edit")}><Pencil />{!compact && t(direct ? "edit" : "askEdit")}</Button>
      {canDelete && <Button variant="outline" size={size} className={compact ? "text-destructive" : "h-10 text-destructive"} aria-label={`${t(direct ? "delete" : "askDelete")} ${name}`} title={t(direct ? "delete" : "askDelete")} onClick={() => setOpen("delete")}><Trash2 />{!compact && t(direct ? "delete" : "askDelete")}</Button>}
      {open === "edit" && <MasterDialog master={master} id={id} parentId={parentId} initial={initial} asRequest={!direct} open onOpenChange={() => setOpen(null)} />}
      {open === "delete" && (
        <ReasonDialog
          title={t(direct ? "delete" : "askDelete")} text={t("confirmDelete", { name })} button={t(direct ? "delete" : "sendRequest")} reason={direct ? "none" : "required"} danger onClose={() => setOpen(null)}
          run={(reason) => deleteMasterAction(master, id, reason)} done={(r) => { if (back && !(r as { requested?: boolean }).requested) router.push(back); }}
        />
      )}
    </span>
  );
}
