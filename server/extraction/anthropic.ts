import { createHash } from "node:crypto";
import { fixtureContract } from "./contract.ts";
import { detectsFixtureInjection } from "./provider.ts";

export const anthropicProvider = "anthropic";
export const anthropicModel = "claude-haiku-4-5-20251001";
export const liveBinding = "anthropic-live";
const maxTokens = 1024;
const contextTokens = 200_000;
const inputRate = 1;
const outputRate = 5;

export type LiveConfig = { key:string; dailyCap:number };
export type LiveLedger = {
  reserve(cap:number):Promise<string|null>;
  settle(id:string, cost:number):Promise<void>;
};

export function liveConfig(ownerId:string, env = process.env, keyName:"SEWRELAY_ANTHROPIC_API_KEY"|"SEWRELAY_GROQ_API_KEY"|"SEWRELAY_OPENAI_API_KEY" = "SEWRELAY_ANTHROPIC_API_KEY"):LiveConfig|null {
  const cap = env.SEWRELAY_LIVE_AI_DAILY_CAP ?? "";
  const key = env[keyName];
  if (env.SEWRELAY_LIVE_AI !== "1" || ownerId !== env.SEWRELAY_LIVE_AI_OWNER ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(ownerId) ||
      !/^(?:[1-9]|[1-6][0-9]|70)$/.test(cap) || !key?.trim()) return null;
  return {key,dailyCap:Number(cap)};
}

function strict(properties:Record<string,unknown>) {
  return {type:"object",additionalProperties:false,required:Object.keys(properties),properties};
}

const claim = strict({start:{type:"integer"},end:{type:"integer"},text:{type:"string"},value:{type:"string"}});
const fields = Object.keys(fixtureContract.outputSchema.variants.quotation.properties.fields.properties);
const schema = strict({
  kind:{type:"string",enum:["quotation"]},
  fields:strict(Object.fromEntries(fields.map(field=>[field,{$ref:"#/$defs/claim"}]))),
});
export const quotationSchema = {...schema,$defs:{claim}};
const responseFormat = {type:"json_schema",schema:quotationSchema};
export const quotationInstructions = fixtureContract.instructions + "\nIf any required fact is absent or contradictory, use empty claim text and value rather than guessing.";
export const livePromptHash = createHash("sha256")
  .update(JSON.stringify([anthropicModel,maxTokens,quotationInstructions,responseFormat])).digest("hex");

export function containsWalletMaterial(text:string) {
  const normalized = text.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/gu,"");
  return /\b(?:0x)?[a-f\d]{64}\b|\b0x[a-f\d]{40}\b|\b(?:xprv|tprv)[1-9A-HJ-NP-Za-km-z]{40,}|\b(?:mnemonic|keystore|secret recovery)\b/iu.test(normalized);
}

function usageCost(usage:Record<string,unknown>|undefined) {
  const input = usage?.input_tokens;
  const output = usage?.output_tokens;
  if (typeof input!=="number" || !Number.isInteger(input) || input<0 || input>contextTokens ||
      typeof output!=="number" || !Number.isInteger(output) || output<0 || output>maxTokens ||
      (usage?.cache_creation_input_tokens ?? 0)!==0 || (usage?.cache_read_input_tokens ?? 0)!==0) return null;
  return input*inputRate+output*outputRate;
}

export async function requestAnthropic(config:LiveConfig|null, text:string, ledger:LiveLedger, transport=fetch, onDispatch=()=>{}) {
  if (!config || !text || text.length>8000 || (detectsFixtureInjection(text) || containsWalletMaterial(text))) return null;
  try {
    const reservation = await ledger.reserve(config.dailyCap);
    if (!reservation) return null;
    onDispatch();
    const response = await transport("https://api.anthropic.com/v1/messages",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(12_000),
      headers:{"x-api-key":config.key,"anthropic-version":"2023-06-01","content-type":"application/json"},
      body:JSON.stringify({model:anthropicModel,max_tokens:maxTokens,system:quotationInstructions,
        messages:[{role:"user",content:text}],output_config:{format:responseFormat}}),
    });
    if (!response.ok) return null;
    const result = await response.json();
    if (result.model!==anthropicModel) return null;
    const cost = usageCost(result.usage);
    if (cost===null) return null;
    await ledger.settle(reservation,cost);
    if (result.stop_reason!=="end_turn" || result.content?.length!==1 ||
        result.content[0].type!=="text" || typeof result.content[0].text!=="string" ||
        result.content[0].text.length>12000) return null;
    return result.content[0].text as string;
  } catch {
    return null;
  }
}
