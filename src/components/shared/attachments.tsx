"use client";

import { FileText, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileInput, type Uploaded } from "@/components/forms/file-input";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteAttachmentAction, linkAttachmentsAction } from "@/modules/actions";
import { useT } from "./i18n";
import { ReasonDialog } from "./reason-dialog";

/** Photos and papers of a record. Pictures open large, other files open in the browser or download. */
export function Attachments({ files, entityType, entityId, canAdd, canDelete }: { files: Uploaded[]; entityType: string; entityId: string; canAdd: boolean; canDelete: boolean }) {
  const t = useT();
  const router = useRouter();
  const [removing, setRemoving] = useState<Uploaded | null>(null);
  return (
    <div className="space-y-3">
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {files.map((f) => (
            <li key={f.id} className="w-28">
              <div className="relative">
                {f.mimeType.startsWith("image/") ? (
                  <Dialog>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <DialogTrigger aria-label={f.fileName}><img src={`/api/files/${f.id}`} alt={f.fileName} className="size-28 rounded-md border object-cover" /></DialogTrigger>
                    <DialogContent className="max-h-[92dvh] sm:max-w-4xl" aria-describedby={undefined}>
                      <DialogTitle className="truncate pr-8">{f.fileName}</DialogTitle>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/files/${f.id}`} alt={f.fileName} className="max-h-[78dvh] w-full object-contain" />
                    </DialogContent>
                  </Dialog>
                ) : (
                  <a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="grid size-28 place-items-center rounded-md border hover:bg-accent"><FileText className="size-10 text-muted-foreground" aria-hidden /></a>
                )}
                {canDelete && <button type="button" aria-label={`${t("delete")} ${f.fileName}`} className="absolute top-1 right-1 grid size-8 place-items-center rounded bg-white/90 text-destructive" onClick={() => setRemoving(f)}><Trash2 className="size-4" /></button>}
              </div>
              <p className="mt-1 truncate text-xs">{f.fileName}</p>
            </li>
          ))}
        </ul>
      )}
      {!files.length && !canAdd && <p className="text-muted-foreground">{t("noFiles")}</p>}
      {canAdd && <FileInput files={[]} onChange={async (added) => { await linkAttachmentsAction(added.map((a) => a.id), entityType, entityId); router.refresh(); }} />}
      {removing && <ReasonDialog title={t("delete")} text={t("confirmDelete", { name: removing.fileName })} button={t("delete")} danger reason="none" onClose={() => setRemoving(null)} run={() => deleteAttachmentAction(removing.id)} />}
    </div>
  );
}
