import { Stepper } from "../ui/components";

export function orderStage(state: string): "Order" | "Compare" | "Approve" {
  if (state === "intake") return "Order";
  return state === "sourcing" ? "Compare" : "Approve";
}
export function OrderJourney({ stage }: { stage: ReturnType<typeof orderStage> }) {
  return <Stepper steps={["Order", "Compare", "Approve", "Pay · unavailable"]} current={stage} />;
}
