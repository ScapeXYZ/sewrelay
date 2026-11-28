"use client";

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { confirmIntakeAction, createOrderAction, recordQuoteAction } from "./actions";

function MutationForm({ action, button, children }: {
  action: typeof createOrderAction; button: string; children: ReactNode;
}) {
  const [result, submit, pending] = useActionState(action, { error: "" });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => submit(data));
  }
  return <form action={submit} onSubmit={onSubmit} className="entry-form" aria-busy={pending}>
    <fieldset disabled={pending}>{children}</fieldset>
    {result.error && <p role="alert">{result.error}</p>}
    <button className="primary" type="submit" disabled={pending}>{pending ? "Saving…" : button}</button>
  </form>;
}

function Field({ name, type = "text", max = 128, optional = false }: {
  name: string; type?: string; max?: number; optional?: boolean;
}) {
  return <label>{name}{optional && " (optional)"}<input name={name} type={type} maxLength={max}
    required={!optional} inputMode={type === "text" && ["Quantity", "Decimals"].includes(name) ? "numeric" : undefined} /></label>;
}

function CurrencyFields() {
  return <div className="form-grid">
    <label>Currency<select name="Currency" defaultValue="USD">
      <option>USD</option><option>NGN</option><option>USDT</option><option>CNGN</option>
    </select></label>
    <Field name="Decimals" max={3} />
  </div>;
}

function UnresolvedFields() {
  return <label>Unresolved fields (optional)<textarea name="Unresolved fields" rows={2}
    maxLength={12000} placeholder="One reference per line, e.g. material-color" /></label>;
}

export function OrderForm({ requestKey }: { requestKey: string }) {
  const [items, setItems] = useState([0]);
  const [nextItem, setNextItem] = useState(1);
  return <MutationForm action={createOrderAction} button="Create order">
    <input type="hidden" name="Request key" value={requestKey} />
    <p className="hint">New orders start at revision 1. Enter date and time in UTC. Use a reference for the source evidence.</p>
    <Field name="Order identifier" />
    {items.map((id, index) => <fieldset className="spec-item" key={id}>
      <legend>Specification item {index + 1}</legend>
      <label>Specification<textarea name="Specification" required maxLength={4000} rows={2} /></label>
      <div className="form-grid"><Field name="Quantity" max={16} /><Field name="Unit" /></div>
      {items.length > 1 && <button type="button" className="quiet" onClick={() => setItems(items.filter(item => item !== id))}>
        Remove item {index + 1}
      </button>}
    </fieldset>)}
    <button type="button" className="quiet" onClick={() => {
      setItems([...items, nextItem]);
      setNextItem(nextItem + 1);
    }}>Add specification item</button>
    <CurrencyFields />
    <div className="form-grid"><Field name="Revenue" max={334} /><Field name="Delivery deadline" type="datetime-local" /></div>
    <Field name="Evidence reference" />
    <UnresolvedFields />
  </MutationForm>;
}

type Context = { orderId: string; revision: number; version: number; requestKey: string };
function ContextFields({ orderId, revision, version, requestKey }: Context) {
  return <>
    <input type="hidden" name="Record ID" value={orderId} />
    <input type="hidden" name="Revision" value={revision} />
    <input type="hidden" name="State version" value={version} />
    <input type="hidden" name="Request key" value={requestKey} />
  </>;
}

export function ConfirmIntakeForm(props: Context) {
  return <MutationForm action={confirmIntakeAction} button="Confirm intake and start sourcing">
    <ContextFields {...props} />
    <p className="hint">Confirm that the specification is complete and usable for sourcing.</p>
  </MutationForm>;
}

export function QuoteForm(props: Context) {
  return <MutationForm action={recordQuoteAction} button="Save manual quotation">
    <ContextFields {...props} />
    <p className="hint">Enter terms manually. Use UTC for all dates and times. Pasted text is stored as private source evidence.</p>
    <div className="form-grid"><Field name="Supplier reference" /><Field name="Quotation identifier" /></div>
    <Field name="Recipient reference" />
    <CurrencyFields />
    <div className="form-grid"><Field name="Materials" max={334} /><Field name="Labor" max={334} /></div>
    <div className="form-grid">
      <label>Availability<select name="Availability" defaultValue="" required>
        <option value="" disabled>Select availability</option>
        <option value="available">Available</option><option value="unavailable">Unavailable</option><option value="unknown">Unknown</option>
      </select></label>
      <Field name="Delivery deadline" type="datetime-local" />
    </div>
    <div className="form-grid"><Field name="Source date" type="date" /><Field name="Valid from" type="datetime-local" /></div>
    <div className="form-grid"><Field name="Expiry" type="datetime-local" /><Field name="Evidence reference" /></div>
    <label>Forwarded quotation (optional)<textarea name="Forwarded quotation" rows={4} maxLength={8000}
      placeholder="Paste forwarded WhatsApp text, or use only a source file reference above." /></label>
    <UnresolvedFields />
    <label className="check"><input name="Manual confirmation" value="confirmed" type="checkbox" required />
      I reviewed and confirm these structured quotation fields.
    </label>
  </MutationForm>;
}
