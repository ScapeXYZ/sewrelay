import { anthropicModel, liveBinding, liveConfig, livePromptHash, requestAnthropic } from "./anthropic.ts";
import { groqModel, groqPromptHash, requestGroq } from "./groq.ts";

type LiveProvider = {
  id:"anthropic"|"groq";
  name:string;
  model:string;
  binding:string;
  promptHash:string;
  request:typeof requestGroq;
};

const anthropic:LiveProvider = {
  id:"anthropic",name:"Anthropic",model:anthropicModel,binding:liveBinding,promptHash:livePromptHash,request:requestAnthropic,
};
const groqProvider:LiveProvider = {
  id:"groq",name:"Groq",model:groqModel,binding:"groq-live",promptHash:groqPromptHash,request:requestGroq,
};

export function liveProviderById(id:unknown) {
  return id==="anthropic" ? anthropic : id==="groq" ? groqProvider : null;
}

export function liveProviderByBinding(binding:string) {
  return binding===anthropic.binding ? anthropic : binding===groqProvider.binding ? groqProvider : null;
}

export function configuredProvider(ownerId:string,env=process.env) {
  const provider = liveProviderById(env.SEWRELAY_LIVE_AI_PROVIDER ?? "anthropic");
  if (!provider) return null;
  const config = liveConfig(ownerId,env,provider.id==="groq" ? "SEWRELAY_GROQ_API_KEY" : "SEWRELAY_ANTHROPIC_API_KEY");
  return config ? {provider,config} : null;
}
