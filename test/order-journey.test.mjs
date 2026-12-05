import assert from "node:assert/strict";
import { test } from "node:test";
import { orderProgress } from "../app/orders/journey-status.ts";

const order = { id: "example", reference: "synthetic-order", state: "intake", unresolved_fields: [] };

test("intake links to the available next step", () => {
  assert.equal(orderProgress({ ...order, unresolved_fields: ["quantity"] }).label, "Intake incomplete");
  assert.equal(orderProgress({ ...order, unresolved_fields: ["quantity"] }).target, "/orders/example?edit=order");
  assert.equal(orderProgress(order).target, "/orders/example#order-specification");
});

test("sourcing and proposal point to their existing controls", () => {
  assert.equal(orderProgress({ ...order, state: "sourcing" }).target, "/orders/example/sourcing#compare");
  assert.equal(orderProgress({ ...order, state: "proposed_plan" }).label, "Supplier proposal awaiting review");
  assert.equal(orderProgress({ ...order, state: "proposed_plan" }).target, "/orders/example/sourcing#approve");
});

test("only a current sourcing confirmation displays Sourcing confirmed", () => {
  const awaiting = { ...order, state: "awaiting_approval" };
  assert.equal(orderProgress(awaiting).label, "Sourcing confirmation required");
  assert.equal(orderProgress(awaiting, "current").label, "Sourcing confirmed");
  assert.equal(orderProgress(awaiting, "expired").label, "Sourcing confirmation expired");
  assert.equal(orderProgress(awaiting, "superseded").label, "Sourcing confirmation superseded");
  assert.equal(orderProgress({ ...order, state: "sourcing" }, "superseded").label, "Sourcing in progress");
  assert.equal(orderProgress(awaiting, "current").stage, "Approve");
});

test("failed and reconciliation orders do not point to a financial or approval action", () => {
  for (const [state, label] of [["failed", "Order failed"], ["reconciliation", "Reconciliation required"]]) {
    const status = orderProgress({ ...order, state }, "current");
    assert.equal(status.label, label);
    assert.equal(status.target, "/orders/example#order-activity");
    assert.equal(status.stage, null);
  }
});
