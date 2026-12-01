import { createHash } from "node:crypto";
import { containsWalletMaterial, quotationInstructions, quotationSchema, type LiveConfig, type LiveLedger } from "./anthropic.ts";
import { detectsFixtureInjection } from "./provider.ts";

export const openaiModel = "gpt-6-luna";
const contextTokens = 1_050_000;
const maxTokens = 4096;
const settings = {
  model:openaiModel,store:false,service_tier:"default",reasoning_effort:"none",max_completion_tokens:maxTokens,
  response_format:{type:"json_schema",json_schema:{name:"quotation",strict:true,schema:quotationSchema}},
};
export const openaiPromptHash = createHash("sha256").update(JSON.stringify([settings,quotationInstructions])).digest("hex");

export async function requestOpenAI(config:LiveConfig|null,text:string,ledger:LiveLedger,transport=fetch,
  onDispatch=()=>{},onStatus:(status:number)=>void=()=>{}) {
  if (!config || !text || text.length>8000 || detectsFixtureInjection(text) || containsWalletMaterial(text)) return null;
  try {
    const reservation = await ledger.reserve(config.dailyCap);
    if (!reservation) return null;
    onDispatch();
    const response = await transport("https://api.openai.com/v1/chat/completions",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(12_000),
      headers:{authorization:`Bearer ${config.key}`,"content-type":"application/json"},
      body:JSON.stringify({...settings,messages:[
        {role:"developer",content:quotationInstructions},{role:"user",content:text},
      ]}),
    });
    onStatus(response.status);
    if (!response.ok) return null;
    const result = await response.json();
    if (result?.model!==openaiModel) return null;
    const input = result.usage?.prompt_tokens;
    const output = result.usage?.completion_tokens;
    const cacheWrites = result.usage?.prompt_tokens_details?.cache_write_tokens ?? 0;
    if (!Number.isInteger(input) || input<0 || input>contextTokens ||
        !Number.isInteger(output) || output<0 || output>maxTokens || input+output>contextTokens ||
        !Number.isInteger(cacheWrites) || cacheWrites<0 || cacheWrites>input) return null;
    // Price cache reads as uncached and include the possible regional premium.
    // Rates are in two-hundredths of a microdollar before adding that premium.
    const longContext = input>272_000;
    const inputCost = longContext ? 40*input+10*cacheWrites : 20*input+5*cacheWrites;
    const outputCost = (longContext ? 150 : 100)*output;
    await ledger.settle(reservation,Math.ceil(11*(inputCost+outputCost)/2000));
    if (!Array.isArray(result.choices) || result.choices.length!==1) return null;
    const {finish_reason:finish,message} = result.choices[0];
    if (finish!=="stop" || message?.role!=="assistant" || (message.refusal ?? null)!==null ||
        (message.tool_calls ?? null)!==null || (message.function_call ?? null)!==null ||
        typeof message.content!=="string" || message.content.length>12000) return null;
    return message.content as string;
  } catch {
    return null;
  }
}
