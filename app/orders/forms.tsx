"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent, type ReactNode } from "react";
import { confirmIntakeAction, createOrderAction, recordQuoteAction, reviseOrderAction, reviseQuoteAction } from "./actions";

type Values = Record<string, string>;

export function MutationForm({ action, button, children, capture, observe }: {
  action: typeof createOrderAction; button: string; children: ReactNode; capture?: (data: FormData) => void; observe?: (data: FormData) => void;
}) {
  const [result, submit, pending] = useActionState(action, { error: "" });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    capture?.(data);
    startTransition(() => submit(data));
  }
  return <form action={submit} onSubmit={onSubmit} onChange={observe ? event => observe(new FormData(event.currentTarget)) : undefined} className={observe ? "entry-form order-entry-form" : "entry-form"} aria-busy={pending}>
    <fieldset disabled={pending}>{children}</fieldset>
    {result.error && <p role="alert">{result.error}</p>}
    <button className="primary" type="submit" disabled={pending}>{pending ? "Saving…" : button}</button>
  </form>;
}

function Field({ name, label = name, type = "text", max = 128, optional = false, values, readOnly = false }: {
  name: string; label?: string; type?: string; max?: number; optional?: boolean; values?: Values; readOnly?: boolean;
}) {
  return <label>{label}{optional && " (optional)"}<input onInvalid={event => { const details = event.currentTarget.closest("details"); if (details) details.open = true; }} name={name} type={type} maxLength={max} defaultValue={values?.[name]} readOnly={readOnly}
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
  return <label>What still needs checking? (optional)<textarea name="Unresolved fields" rows={2}
    defaultValue={values["Unresolved fields"]} maxLength={12000} placeholder="One detail per line, such as fabric colour" /></label>;
}

export function OrderForm({ requestKey, context, values = {}, specification = [] }: {
  requestKey: string; context?: Context; values?: Values; specification?: { description: string; quantity: number; unit: string }[];
}) {
  const [items, setItems] = useState(Array.from({ length: specification.length || 1 }, (_, index) => index));
  const [nextItem, setNextItem] = useState(items.length);
  const precision = useRef<HTMLInputElement>(null);
  const precisionEdited = useRef(false);
  const [summary, setSummary] = useState({
    revenue: values.Revenue ?? "", currency: values.Currency ?? "USD", deadline: values["Delivery deadline (WAT)"] ?? "",
    quantities: specification.map(item => String(item.quantity)), units: specification.map(item => item.unit),
  });
  function observe(data: FormData) {
    setSummary({
      revenue: String(data.get("Revenue") ?? ""), currency: String(data.get("Currency") ?? ""),
      deadline: String(data.get("Delivery deadline (WAT)") ?? ""),
      quantities: data.getAll("Quantity").map(String), units: data.getAll("Unit").map(String),
    });
  }
  function removeProduct(id: number, index: number) {
    setItems(items.filter(item => item !== id));
    setSummary(previous => ({
      ...previous, quantities: previous.quantities.filter((_, position) => position !== index),
      units: previous.units.filter((_, position) => position !== index),
    }));
  }
  const quantities = items.map((_, index) => {
    const quantity = summary.quantities[index]?.trim();
    return quantity ? [quantity, summary.units[index]?.trim()].filter(Boolean).join(" ") : "Quantity not entered";
  });
  return <MutationForm action={context ? reviseOrderAction : createOrderAction} button={context ? "Save order revision" : "Create order"} observe={observe}>
    {context ? <ContextFields {...context} /> : <input type="hidden" name="Request key" value={requestKey} />}
    {context && <p className="hint">Saving creates a new revision.</p>}
    <section className="order-form-section" aria-labelledby="order-products-heading">
      <h2 id="order-products-heading">Products</h2>
      {items.map((id, index) => <fieldset className="spec-item" key={id}>
        <legend>Product {index + 1}</legend>
        <label>What are you making?<textarea name="Specification" required maxLength={4000} rows={2} defaultValue={specification[id]?.description} /></label>
        <div className="form-grid">
          <Field name="Quantity" label="How many?" max={16} values={specification[id] ? { Quantity: String(specification[id].quantity) } : {}} />
          <Field name="Unit" label="Unit (for example, pieces)" values={specification[id] ? { Unit: specification[id].unit } : {}} />
        </div>
        {items.length > 1 && <button type="button" className="quiet" onClick={() => removeProduct(id, index)}>Remove product {index + 1}</button>}
      </fieldset>)}
      <button type="button" className="quiet add-product" onClick={() => {
        setItems([...items, nextItem]);
        setNextItem(nextItem + 1);
      }}><span aria-hidden="true">＋</span> Add another product</button>
    </section>
    <div className="order-terms-grid">
      <section className="order-form-section" aria-labelledby="order-value-heading">
        <h2 id="order-value-heading">Customer order value</h2>
        <label>Currency<select name="Currency" defaultValue={values.Currency ?? "USD"} onChange={event => {
          if (!context && values.Decimals === undefined && precision.current && !precisionEdited.current) {
            precision.current.value = ["USDT", "CNGN"].includes(event.currentTarget.value) ? "6" : "2";
          }
        }}><option value="USD">US dollar (USD)</option><option value="NGN">Nigerian naira (₦)</option><option value="USDT">Tether (USD₮)</option><option value="CNGN">cNGN</option></select></label>
        <Field name="Revenue" label="How much is the customer paying?" max={334} values={values} />
      </section>
      <section className="order-form-section" aria-labelledby="order-deadline-heading">
        <h2 id="order-deadline-heading">Delivery deadline</h2>
        <Field name="Delivery deadline (WAT)" label="When is it needed? (WAT)" type="datetime-local" values={values} />
        <p className="hint">Use West Africa Time (UTC+1).</p>
      </section>
    </div>
    <section className="order-form-section" aria-labelledby="order-evidence-heading">
      <h2 id="order-evidence-heading">Evidence</h2>
      <Field name="Evidence reference" label="Customer order evidence reference" values={values} />
      <p className="hint">Use a reference you can trace back to the original customer order.</p>
      <details className="form-advanced"><summary>Advanced details</summary><div>
        <Field name="Order identifier" label="Order reference" values={{ ...values, "Order identifier": values["Order identifier"] ?? `ORD-${requestKey.replaceAll("-", "").slice(0, 16).toUpperCase()}` }} readOnly={!!context} />
        <label>Accounting decimal places<input onInvalid={event => { const details = event.currentTarget.closest("details"); if (details) details.open = true; }} ref={precision} name="Decimals" inputMode="numeric" maxLength={3} defaultValue={values.Decimals ?? (["USDT", "CNGN"].includes(values.Currency ?? "") ? "6" : "2")} required onChange={() => { precisionEdited.current = true; }} /></label>
        <p className="hint">This controls precision for the saved order. Onchain USD₮ and cNGN use six decimals.</p>
        <UnresolvedFields values={values} />
      </div></details>
    </section>
    <section className="order-form-section order-form-summary" aria-labelledby="order-summary-heading">
      <h2 id="order-summary-heading">Order summary</h2>
      <dl className="details">
        <div><dt>Products</dt><dd>{items.length}</dd></div>
        <div><dt>Quantity</dt><dd>{quantities.join(" · ")}</dd></div>
        <div><dt>Customer order value</dt><dd>{summary.revenue.trim() || "Not entered"} · {summary.currency === "USDT" ? "USD₮" : summary.currency === "CNGN" ? "cNGN" : summary.currency}</dd></div>
        <div><dt>Delivery deadline</dt><dd>{summary.deadline ? summary.deadline.replace("T", " at ") + " WAT" : "Not entered"}</dd></div>
      </dl>
    </section>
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
  return <MutationForm action={confirmIntakeAction} button="Confirm & compare suppliers">
    <ContextFields {...props} />
    <p className="hint">Confirm the order details before comparing offers.</p>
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
    <p className="hint">Enter the terms from a quotation you collected. Use UTC for times. Pasted text is stored privately as source evidence.</p>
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
