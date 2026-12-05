import assert from "node:assert/strict";
import { test } from "node:test";
import { formatOrderDeadlineWat, readOrderForm } from "../server/intake-input.ts";
import { orderForm } from "./intake-fixtures.mjs";

function watForm(value) {
  const form = orderForm();
  form.delete("Delivery deadline");
  form.set("Delivery deadline (WAT)", value);
  return form;
}

test("WAT midnight crosses the UTC day, month and year boundary", () => {
  assert.equal(readOrderForm(watForm("2091-01-01T00:30")).order.deliveryDeadline, Date.parse("2090-12-31T23:30:00Z"));
  assert.equal(readOrderForm(watForm("2092-03-01T00:00")).order.deliveryDeadline, Date.parse("2092-02-29T23:00:00Z"));
});

test("editing displays WAT while resubmission preserves the saved UTC instant and precision", () => {
  const initial = readOrderForm(orderForm()).order;
  const edit = watForm(formatOrderDeadlineWat(new Date(initial.deliveryDeadline)));
  const revised = readOrderForm(edit, 2).order;
  assert.equal(revised.deliveryDeadline, initial.deliveryDeadline);
  assert.equal(revised.decimals, initial.decimals);
  assert.equal(revised.customerRevenue, initial.customerRevenue);
  assert.equal(revised.revision, 2);
});

test("invalid calendar times and ambiguous deadline fields are rejected", () => {
  for (const bad of ["2091-02-29T00:00", "2090-06-31T22:00", "2090-01-01T24:00", "2090-01-01T00:00Z"]) {
    assert.throws(() => readOrderForm(watForm(bad)), /Delivery deadline/);
  }
  const both = watForm("2090-10-15T16:00");
  both.set("Delivery deadline", "2090-10-15T15:00");
  assert.throws(() => readOrderForm(both), /Delivery deadline/);
});
