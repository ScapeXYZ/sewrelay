import { atomicAmount } from "../intake-input.ts";
import { parseOrder, parseSupplierQuote } from "../../src/schemas.ts";
import { choice, integer, reference, ValidationError } from "../../src/validation.ts";
import { fixtureContract, parseFixtureOutput, quotationRoles, type Claim, type QuotationRole } from "./contract.ts";

export const extractionKind = choice(["order","quotation"]);
export type ExtractionKind = ReturnType<typeof extractionKind>;
type Field = { start: number; end: number; text: string };
export type GroundingRecord = {
  field:string; outcome:"accepted"|"rejected"|"masked"; start:number|null; end:number|null; sourceText:string|null;
  claimIndex:number; claimOutcome:"accepted"|"rejected_masked"|"ungrounded"|"possible_injection";
  reasonCode:string; claimText:string|null;
};

const labels = {
  description:["item","work"], quantity:["quantity","how many"], unit:["unit"],
  revenue:["revenue","customer price"], materials:["materials","material cost"], labor:["labour","labor","workmanship"],
  availability:["availability","stock"], delivery:["delivery","ready by"],
  validFrom:["valid from","start"], expires:["expires","valid till"],
} as const;
type Role = keyof typeof labels;

export type ExtractionContext = { orderId:string; orderRevision:number; quoteId:string | null; recipientReference:string | null; sourceReference:string };
export type Failure = "injection_detected" | "unknown_fixture" | "provider_exhausted" | "invalid_json" | "schema_invalid" |
  "missing_field" | "contradictory_field" | "ungrounded_value" | "unsupported_value" | "mixed_currency" | "ambiguous_sensitive_value";

export class GroundingError extends Error {
  constructor(readonlyCode: Failure) {
    super(readonlyCode);
    this.code = readonlyCode;
  }
  readonly code: Failure;
}
function reject(code: Failure): never { throw new GroundingError(code); }

function groundedLines(source: string) {
  const values = new Map<string,Field[]>();
  for (const line of source.matchAll(/^[ \t]*([^:\r\n]+?):[ \t]*([^\r\n]*?)[ \t]*\r?$/gm)) {
    const label = line[1]!.trim().toLowerCase();
    const text = line[2]!;
    const start = line.index + line[0].indexOf(":",line[0].indexOf(line[1]!)) + 1 +
      (line[0].slice(line[0].indexOf(":")+1).match(/^[ \t]*/)?.[0].length ?? 0);
    const field = { text, start, end:start+text.length };
    values.set(label,[...(values.get(label) ?? []),field]);
  }
  return (role: Role) => labels[role].flatMap(label => values.get(label) ?? []);
}

function modelClaims(output:unknown) {
  const fields = (output as {fields?:unknown} | null)?.fields;
  return fields && typeof fields==="object" && !Array.isArray(fields) ? Object.entries(fields) : [];
}

function claimParts(claim:unknown) {
  if (typeof claim==="string") return [claim];
  if (!claim || typeof claim!=="object") return [];
  const {text,value} = claim as {text?:unknown;value?:unknown};
  return [text,value].filter((part):part is string => typeof part==="string");
}

export function hasInjectionClaim(output:unknown, detects:(text:string)=>boolean) {
  return modelClaims(output).some(([,claim]) => claimParts(claim).some(detects));
}

// Use only prepared offsets and sanitized model text. Unrecognized field names never leave parsing.
export function rejectedGrounding(kind:ExtractionKind, source:string, output:unknown, reason:Failure,
  detects:(text:string)=>boolean, sanitize:(text:string)=>string):GroundingRecord[] {
  const known = fixtureContract.outputSchema.variants[kind].properties.fields.properties;
  const lookup = groundedLines(source);
  return modelClaims(output).map(([role,claim],index):GroundingRecord => {
    const recognized = Object.hasOwn(known,role);
    const matches = recognized ? lookup(role as Role) : [];
    const candidate = matches.length===1 && matches[0]?.text ? matches[0] : null;
    const parts = claimParts(claim);
    const flagged = parts.find(detects);
    const masked = candidate?.text.includes("*");
    const modelText = flagged ?? parts[0];
    return {field:recognized ? role : "unrecognized",claimIndex:index+1,
      outcome:flagged ? "rejected" : masked ? "masked" : "rejected",
      claimOutcome:flagged ? "possible_injection" : masked ? "rejected_masked" : "ungrounded",
      reasonCode:flagged ? "possible_injection" : masked ? "masked_source" : recognized ? reason : "unrecognized_field",
      start:candidate?.start ?? null,end:candidate?.end ?? null,sourceText:null,
      claimText:modelText===undefined ? null : sanitize(modelText)};
  });
}

const questions: Record<Role,string> = {
  description:"the item or work description", quantity:"the quantity", unit:"the unit",
  revenue:"the customer price and currency", materials:"the material cost and currency",
  labor:"the labor cost and currency", availability:"availability", delivery:"the delivery deadline",
  validFrom:"the quote start date", expires:"the quote expiry date",
};

export function missingInformation(kind: ExtractionKind, source: string) {
  const lookup = groundedLines(source);
  const roles = Object.keys(fixtureContract.outputSchema.variants[kind].properties.fields.properties) as Role[];
  const missing = roles.flatMap(role => {
    const matches = lookup(role);
    if (!matches.length || (matches.length === 1 && matches[0]?.text === "")) {
      return [{ field:role, basis:matches.length ? "blank" : "absent", spans:matches }];
    }
    return [];
  });
  if (!missing.length) return undefined;
  return {
    missing,
    draftSupplierMessage:kind === "quotation"
      ? "Hello, could you please confirm " + missing.map(item => questions[item.field]).join("; ") + "?"
      : null,
  };
}

function requiredLine(source: string) {
  const lookup = groundedLines(source);
  return (role: Role) => {
    const matches = lookup(role);
    if (!matches.length || !matches[0]?.text) reject("missing_field");
    if (matches.length !== 1) reject("contradictory_field");
    return matches[0];
  };
}

function fiat(raw: string) {
  const match = /^(NGN|USD|₦) ?((?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,2})?)$/.exec(raw);
  if (!match || match[0] !== raw) reject("unsupported_value");
  return { currency:match[1] === "₦" ? "NGN" : match[1]!, atomic:atomicAmount(match[2]!.replaceAll(",",""),2) };
}

function instant(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw.startsWith("0000")) reject("unsupported_value");
  const parsed = new Date(raw+"T00:00:00.000Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== raw) reject("unsupported_value");
  return parsed.getTime();
}

function availability(raw: string) {
  const entry = raw.toLowerCase();
  if (["available","dey","in stock"].includes(entry)) return "available";
  if (["unavailable","no dey","out of stock"].includes(entry)) return "unavailable";
  if (entry === "unknown") return entry;
  return reject("unsupported_value");
}

export type SourceDiagnostic = "source_missing"|"source_ambiguous"|"source_masked"|"source_text_mismatch"|"source_normalization";

export class LiveQuotationGroundingError extends GroundingError {
  readonly field:QuotationRole;
  readonly category:SourceDiagnostic;
  constructor(code:Failure,field:QuotationRole,category:SourceDiagnostic) {
    super(code);
    this.field = field;
    this.category = category;
  }
}

const quoteNormalization = {
  materials:(text:string)=>fiat(text).atomic,
  labor:(text:string)=>fiat(text).atomic,
  availability,
  delivery:instant,
  validFrom:instant,
  expires:instant,
};

export function verifyLiveQuotationText(source:string, fields:Record<QuotationRole,string>, context:ExtractionContext) {
  const lookup = groundedLines(source);
  const claims = Object.fromEntries(quotationRoles.map(field=>{
    const matches = lookup(field);
    if (matches.length>1) throw new LiveQuotationGroundingError("contradictory_field",field,"source_ambiguous");
    const span = matches[0];
    if (!span?.text) throw new LiveQuotationGroundingError("missing_field",field,"source_missing");
    if (span.text.includes("*") || fields[field].includes("*")) throw new LiveQuotationGroundingError("ungrounded_value",field,"source_masked");
    if (span.text!==fields[field] || source.slice(span.start,span.end)!==span.text) {
      throw new LiveQuotationGroundingError("ungrounded_value",field,"source_text_mismatch");
    }
    try {
      return [field,{...span,value:String(quoteNormalization[field](span.text))}];
    } catch (error) {
      if (!(error instanceof GroundingError || error instanceof ValidationError)) throw error;
      throw new LiveQuotationGroundingError(error instanceof GroundingError ? error.code : "unsupported_value",field,"source_normalization");
    }
  }));
  return verifySuggestion("quotation",source,{kind:"quotation",fields:claims},context);
}

export function verifySuggestion(kind: ExtractionKind, source: string, output: unknown, context: ExtractionContext) {
  const recorded = requiredLine(source);
  const requireClaim = (role: Role, field: Claim) => {
    const exact = recorded(role);
    if (field.start !== exact.start || field.end !== exact.end || field.text !== exact.text ||
        source.slice(field.start,field.end) !== field.text || field.text.includes("*")) reject("ungrounded_value");
    return field.text;
  };
  const verifyValue = (claim: Claim, value: string | number) => {
    if (claim.value !== String(value)) reject("ungrounded_value");
  };
  if (kind === "order") {
    const { fields } = parseFixtureOutput(fixtureContract,kind,output);
    const description = requireClaim("description",fields.description);
    const quantityText = requireClaim("quantity",fields.quantity);
    if (!/^[1-9]\d{0,15}$/.test(quantityText)) reject("unsupported_value");
    const quantity = integer(1)(Number(quantityText),"quantity");
    const unit = reference(requireClaim("unit",fields.unit),"unit");
    const revenue = fiat(requireClaim("revenue",fields.revenue));
    const delivery = instant(requireClaim("delivery",fields.delivery));
    verifyValue(fields.description,description); verifyValue(fields.quantity,quantity); verifyValue(fields.unit,unit);
    verifyValue(fields.revenue,revenue.atomic); verifyValue(fields.delivery,delivery);
    const core = parseOrder({ id:context.orderId, revision:context.orderRevision, specification:[{description,quantity,unit}],
      currency:revenue.currency, decimals:2, customerRevenue:revenue.atomic, deliveryDeadline:delivery,
      sourceEvidence:context.sourceReference, unresolvedFields:[] });
    return { kind, fields, values:{ specification:core.specification, currency:core.currency, decimals:core.decimals,
      customerRevenue:core.customerRevenue, deliveryDeadline:core.deliveryDeadline } };
  }
  const { fields } = parseFixtureOutput(fixtureContract,kind,output);
  const materials = fiat(requireClaim("materials",fields.materials));
  const labor = fiat(requireClaim("labor",fields.labor));
  if (materials.currency !== labor.currency) reject("mixed_currency");
  const stock = availability(requireClaim("availability",fields.availability));
  const delivery = instant(requireClaim("delivery",fields.delivery));
  const validFrom = instant(requireClaim("validFrom",fields.validFrom));
  const expiresAt = instant(requireClaim("expires",fields.expires));
  verifyValue(fields.materials,materials.atomic); verifyValue(fields.labor,labor.atomic); verifyValue(fields.availability,stock);
  verifyValue(fields.delivery,delivery); verifyValue(fields.validFrom,validFrom); verifyValue(fields.expires,expiresAt);
  const core = parseSupplierQuote({ id:context.quoteId, orderId:context.orderId, orderRevision:context.orderRevision,
    recipient:context.recipientReference, currency:materials.currency, decimals:2, materialsCost:materials.atomic,
    laborCost:labor.atomic, availability:stock, deliveryDeadline:delivery, validFrom, expiresAt,
    sourceEvidence:context.sourceReference, unresolvedFields:[] });
  return { kind, fields, values:{ currency:core.currency, decimals:core.decimals, materialsCost:core.materialsCost,
    laborCost:core.laborCost, availability:core.availability, deliveryDeadline:delivery, validFrom, expiresAt } };
}
