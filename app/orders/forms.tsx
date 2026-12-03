"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent, type ReactNode } from "react";
import { confirmIntakeAction, createOrderAction, recordQuoteAction, reviseOrderAction, reviseQuoteAction } from "./actions";

type Values = Record<string, string>;

export function MutationForm({ action, button, children, capture }: {
  action: typeof createOrderAction; button: string; children: ReactNode; capture?: (data: FormData) => void;
}) {
  const [result, submit, pending] = useActionState(action, { error: "" });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    capture?.(data);
    startTransition(() => submit(data));
  }
  return <form action={submit} onSubmit={onSubmit} className="entry-form" aria-busy={pending}>
    <fieldset disabled={pending}>{children}</fieldset>
    {result.error && <p role="alert">{result.error}</p>}
    <button className="primary" type="submit" disabled={pending}>{pending ? "Saving…" : button}</button>
  </form>;
}

function Field({ name, label = name, type = "text", max = 128, optional = false, values, readOnly = false }: {
  name: string; label?: string; type?: string; max?: number; optional?: boolean; values?: Values; readOnly?: boolean;
}) {
  return <label>{label}{optional && " (optional)"}<input name={name} type={type} maxLength={max} defaultValue={values?.[name]} readOnly={readOnly}
    required={!optional} inputMode={type === "text" && ["Quantity", "Decimals"].includes(name) ? "numeric" : undefined} /></label>;
}

function CurrencyFields({ values }: { values: Values }) {
  return <div className="form-grid">
    <label>Currency<select name="Currency" defaultValue={values.Currency ?? "USD"}>
      <option>USD</option><option>NGN</option><option>USDT</option><option>CNGN</option>
    </select></label>
    <Field name="Decimals" max={3} values={values} />
  </div>;
}

function UnresolvedFields({ values }: { values: Values }) {
  return <label>Unresolved fields (optional)<textarea name="Unresolved fields" rows={2}
    defaultValue={values["Unresolved fields"]} maxLength={12000} placeholder="One reference per line, e.g. material-color" /></label>;
}

export function OrderForm({ requestKey, context, values = {}, specification = [] }: {
  requestKey: string; context?: Context; values?: Values; specification?: { description: string; quantity: number; unit: string }[];
}) {
  const [items, setItems] = useState(Array.from({ length: specification.length || 1 }, (_, index) => index));
  const [nextItem, setNextItem] = useState(items.length);
  return <MutationForm action={context ? reviseOrderAction : createOrderAction} button={context ? "Save order revision" : "Create order"}>
    {context ? <ContextFields {...context} /> : <input type="hidden" name="Request key" value={requestKey} />}
    <p className="hint">{context ? "Saving adds a revision to this order." : "New orders start at revision 1."} Enter date and time in UTC.</p>
    <Field name="Order identifier" values={values} readOnly={!!context} />
    {items.map((id, index) => <fieldset className="spec-item" key={id}>
      <legend>Product requirements {index + 1}</legend>
      <label>What are you making?<textarea name="Specification" required maxLength={4000} rows={2} defaultValue={specification[id]?.description} /></label>
      <div className="form-grid">
        <Field name="Quantity" label="How many?" max={16} values={specification[id] ? { Quantity: String(specification[id].quantity) } : {}} />
        <Field name="Unit" values={specification[id] ? { Unit: specification[id].unit } : {}} />
      </div>
      {items.length > 1 && <button type="button" className="quiet" onClick={() => setItems(items.filter(item => item !== id))}>
        Remove item {index + 1}
      </button>}
    </fieldset>)}
    <button type="button" className="quiet" onClick={() => {
      setItems([...items, nextItem]);
      setNextItem(nextItem + 1);
    }}>Add another product</button>
    <div className="form-section"><h2>Customer value and deadline</h2></div>
    <CurrencyFields values={values} />
    <div className="form-grid"><Field name="Revenue" label="How much is the customer paying?" max={334} values={values} /><Field name="Delivery deadline" label="When is it needed? (UTC)" type="datetime-local" values={values} /></div>
    <Field name="Evidence reference" values={values} />
    <details className="form-advanced"><summary>Unresolved details</summary><div><UnresolvedFields values={values} /></div></details>
  </MutationForm>;
}

export type Context = { orderId: string; revision: number; version: number; requestKey: string };
export function ContextFields({ orderId, revision, version, requestKey }: Context) {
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

export function QuoteForm({ values = {}, edit, ...props }: Context & {
  values?: Values; edit?: { id: string; revision: number };
}) {
  const pasted = useRef<string | null>(null);
  function capture(data: FormData) {
    // Encode before multipart serialization so line endings in the clipboard text survive transport.
    data.set("Exact pasted quotation", JSON.stringify(pasted.current ?? data.get("Forwarded quotation")));
    data.delete("Forwarded quotation");
  }
  return <MutationForm action={edit ? reviseQuoteAction : recordQuoteAction}
    button={edit ? "Save quotation revision" : "Save manual quotation"} capture={capture}>
    <ContextFields {...props} />
    {edit && <>
      <input type="hidden" name="Quotation record ID" value={edit.id} />
      <input type="hidden" name="Quote revision" value={edit.revision} />
    </>}
    <p className="hint">Enter the supplier terms. Use UTC for dates and times. Pasted text is stored as private source evidence.</p>
    <div className="form-grid"><Field name="Supplier reference" values={values} /><Field name="Quotation identifier" values={values} readOnly={!!edit} /></div>
    <Field name="Recipient reference" values={values} />
    <p className="hint">Wallet control not verified</p>
    <CurrencyFields values={values} />
    <div className="form-grid"><Field name="Materials" max={334} values={values} /><Field name="Labor" max={334} values={values} /></div>
    <div className="form-grid">
      <label>Availability<select name="Availability" defaultValue={values.Availability ?? ""} required>
        <option value="" disabled>Select availability</option>
        <option value="available">Available</option><option value="unavailable">Unavailable</option><option value="unknown">Unknown</option>
      </select></label>
      <Field name="Delivery deadline" type="datetime-local" values={values} />
    </div>
    <div className="form-section"><h2>Validity and evidence</h2></div>
    <div className="form-grid"><Field name="Source date" type="date" values={values} /><Field name="Valid from" type="datetime-local" values={values} /></div>
    <div className="form-grid"><Field name="Expiry" type="datetime-local" values={values} /><Field name="Evidence reference" values={values} /></div>
    <label>Forwarded quotation (optional)<textarea name="Forwarded quotation" rows={4} maxLength={8000}
      placeholder={edit ? "Leave blank to retain the prior pasted evidence." : "Paste forwarded WhatsApp text, or use only a source reference above."}
      onChange={() => { pasted.current = null; }} onPaste={event => {
        const field = event.currentTarget;
        if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return;
        const original = event.clipboardData.getData("text/plain");
        event.preventDefault();
        field.value = original;
        pasted.current = original;
      }} /></label>
    <details className="form-advanced"><summary>Unresolved details</summary><div><UnresolvedFields values={values} /></div></details>
    <label className="check"><input name="Manual confirmation" value="confirmed" type="checkbox" required />
      I reviewed and confirm these structured quotation fields.
    </label>
  </MutationForm>;
}
