import { createHash } from "node:crypto";
import { containsWalletMaterial, quotationInstructions, quotationSchema, type LiveConfig, type LiveLedger } from "./anthropic.ts";
import { detectsFixtureInjection } from "./provider.ts";

export const groqModel = "openai/gpt-oss-120b";
const maxTokens = 2048;
const contextTokens = 131_072;
const requestSettings = {
  model: groqModel,
  max_completion_tokens: maxTokens,
  reasoning_effort: "low",
  include_reasoning: false,
  response_format: {type:"json_schema",json_schema:{name:"quotation",strict:false,schema:quotationSchema}},
};
export const groqPromptHash = createHash("sha256")
  .update(JSON.stringify([requestSettings,quotationInstructions])).digest("hex");

export async function requestGroq(config:LiveConfig|null, text:string, ledger:LiveLedger, transport=fetch, onDispatch=()=>{}, onStatus:(status:number)=>void=()=>{}) {
  if (!config || !text || text.length>8000 || detectsFixtureInjection(text) || containsWalletMaterial(text)) return null;
  try {
    const reservation = await ledger.reserve(config.dailyCap);
    if (!reservation) return null;
    onDispatch();
    const response = await transport("https://api.groq.com/openai/v1/chat/completions",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(12_000),
      headers:{authorization:`Bearer ${config.key}`,"content-type":"application/json"},
      body:JSON.stringify({...requestSettings,messages:[
        {role:"system",content:quotationInstructions},{role:"user",content:text},
      ]}),
    });
    onStatus(response.status);
    if (!response.ok) return null;
    const result = await response.json();
    if (result?.model!==groqModel) return null;
    const input = result.usage?.prompt_tokens;
    const output = result.usage?.completion_tokens;
    if (!Number.isInteger(input) || input<0 || input>contextTokens ||
        !Number.isInteger(output) || output<0 || output>maxTokens) return null;
    // Account at list price even when the provider charges zero on the free tier.
    await ledger.settle(reservation,Math.ceil((15*input+60*output)/100));
    if (!Array.isArray(result.choices) || result.choices.length!==1) return null;
    const {finish_reason:finish,message} = result.choices[0];
    if (finish!=="stop" || message?.role!=="assistant" || (message.tool_calls ?? null)!==null ||
        (message.function_call ?? null)!==null || (message.refusal ?? null)!==null || typeof message.content!=="string" || message.content.length>12000) return null;
    return message.content as string;
  } catch {
    return null;
  }
}
