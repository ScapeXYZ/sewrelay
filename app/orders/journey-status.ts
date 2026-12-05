type Order = {
  id: string;
  reference: string | null;
  state: string;
  unresolved_fields: readonly string[] | null;
};

export type ConfirmationStatus = "none" | "current" | "expired" | "superseded";
export type OrderStage = "Order" | "Compare" | "Approve" | null;

export function orderProgress(order: Order, confirmation: ConfirmationStatus = "none", appliesToStep = true) {
  const detail = `/orders/${order.id}`;
  const sourcing = detail + "/sourcing";
  const review = (label: string, action: string) => ({
    label, action, target: sourcing + "#approve", stage: "Approve" as const, progress: 3,
  });
  if (!order.reference && ["intake", "sourcing", "proposed_plan", "awaiting_approval"].includes(order.state)) {
    return { label: "Intake incomplete", action: "View order details", target: detail, stage: "Order" as const, progress: 1 };
  }
  switch (order.state) {
    case "intake":
      return {
        label: "Intake incomplete",
        action: order.unresolved_fields?.length ? "Resolve intake fields" : "Confirm intake",
        target: detail + (order.unresolved_fields?.length ? "?edit=order" : "#order-specification"),
        stage: "Order" as const, progress: 1,
      };
    case "sourcing":
      return { label: "Sourcing in progress", action: "Compare suppliers", target: sourcing + "#compare", stage: "Compare" as const, progress: 2 };
    case "proposed_plan":
      return review("Supplier proposal awaiting review", "Review supplier proposal");
    case "awaiting_approval":
      if (confirmation === "current") return review("Sourcing confirmed", "View sourcing confirmation");
      if (appliesToStep && confirmation === "expired") return review("Sourcing confirmation expired", "Review and reopen sourcing");
      if (appliesToStep && confirmation === "superseded") return review("Sourcing confirmation superseded", "Review and reopen sourcing");
      return review("Sourcing confirmation required", "Review confirmation");
    default:
      return {
        label: order.state === "failed" ? "Order failed" : order.state === "reconciliation" ? "Reconciliation required" : "Settlement unavailable",
        action: "View order activity", target: detail + "#order-activity", stage: null, progress: null,
      };
  }
}
