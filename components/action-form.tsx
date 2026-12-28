"use client";

import { useT } from "@/components/i18n";
import { startTransition, useActionState, type ReactNode } from "react";
import type { ActionState } from "@/lib/errors";

type Props = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children?: ReactNode;
  /** Omit when the children bring their own buttons. */
  submit?: string;
  submitClass?: string;
  className?: string;
};

export function ActionForm({ action, children, submit, submitClass = "btn btn-main", className }: Props) {
  const t = useT();
  const [state, dispatch, pending] = useActionState(action, {});
  return (
    <form
      // Dispatching by hand keeps what was typed when the server reports a mistake;
      // <form action> would clear the fields.
      onSubmit={(e) => {
        e.preventDefault();
        const button = (e.nativeEvent as SubmitEvent).submitter;
        const form = new FormData(e.currentTarget, button);
        startTransition(() => dispatch(form));
      }}
    >
      <fieldset disabled={pending} className={className ?? "min-w-0 space-y-4"}>
        {children}
        {state.error && (
          <p role="alert" className="rounded-md border border-bad/40 bg-bad/5 px-3 py-2 text-bad">
            {state.error}
          </p>
        )}
        {submit && <button className={submitClass}>{pending ? t("កំពុងរក្សាទុក…") : submit}</button>}
      </fieldset>
    </form>
  );
}
