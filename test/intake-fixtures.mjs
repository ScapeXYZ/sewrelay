import { randomUUID } from "node:crypto";

function syntheticForm(values) {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
}

export function orderForm() {
  return syntheticForm({
    "Request key": randomUUID(), "Order identifier": "synthetic-" + randomUUID(),
    Specification: "Synthetic print run", Quantity: "24", Unit: "copies",
    Revenue: "120.000001", Currency: "USD", Decimals: "6",
    "Delivery deadline": "2090-10-15T15:00", "Evidence reference": "synthetic/order",
    "Unresolved fields": "",
  });
}

export function contextForm(id, version = 0) {
  return syntheticForm({ "Request key": randomUUID(), "Record ID": id, Revision: "1", "State version": String(version) });
}

export function quoteForm(id = randomUUID()) {
  const form = contextForm(id, 1);
  for (const [name, value] of Object.entries({
    "Supplier reference": "synthetic-" + randomUUID(), "Quotation identifier": "synthetic-" + randomUUID(),
    "Recipient reference": "synthetic-recipient", Currency: "USD", Decimals: "18",
    Materials: "24.000000000000000001", Labor: "0",
    Availability: "available", "Delivery deadline": "2090-10-14T13:00", "Source date": "2026-11-28",
    "Valid from": "2026-11-28T13:00", Expiry: "2090-10-12T13:00",
    "Evidence reference": "synthetic/quote.txt", "Forwarded quotation": "",
    "Unresolved fields": "", "Manual confirmation": "confirmed",
  })) form.set(name, value);
  return form;
}
