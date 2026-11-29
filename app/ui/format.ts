import { displayAmount } from "../../server/intake-input";

const integer = new Intl.NumberFormat("en-NG");
const wat = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos", year: "numeric", month: "short", day: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function formatAtomic(value: string, decimals: number) {
  const [whole, fraction] = displayAmount(value,decimals).split(".");
  const signed = whole!.startsWith("-");
  const grouped = integer.format(BigInt(signed ? whole!.slice(1) : whole!));
  return (signed ? "-" : "") + grouped + (fraction ? "." + fraction : "");
}

export function formatTime(value: Date) {
  return wat.format(value) + " WAT · " + value.toISOString().slice(0,16).replace("T"," ") + " UTC";
}
