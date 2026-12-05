import { Stepper } from "../ui/components";

import type { OrderStage } from "./journey-status";

export function OrderJourney({ stage }: { stage: OrderStage }) {
  return <Stepper steps={["Order", "Compare", "Confirm", "Pay · unavailable"]} current={stage === "Approve" ? "Confirm" : stage} />;
}
