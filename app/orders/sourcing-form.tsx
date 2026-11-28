import type { ReactNode } from "react";
import { sourcingAction } from "./sourcing-action";
import { ContextFields, MutationForm, type Context } from "./forms";

export function SourcingForm({ context, command, button, save, children }: {
  context: Context; command: string; button: string; save?: string; children?: ReactNode;
}) {
  return <MutationForm action={sourcingAction} button={button}>
    <ContextFields {...context} />
    <input name="Sourcing action" type="hidden" value={command} />
    {children}
    <label className="check"><input name="Owner confirmation" type="checkbox" value="confirmed" required />
      {save ?? "I reviewed the current sourcing details."}
    </label>
  </MutationForm>;
}
