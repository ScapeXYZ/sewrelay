import { anthropicModel, liveBinding, liveConfig, livePromptHash, requestAnthropic } from "./anthropic.ts";
import { groqModel, groqPromptHash, requestGroq } from "./groq.ts";

import { openaiModel, openaiPromptHash, requestOpenAI } from "./openai.ts";

type LiveProvider = {
  id:"anthropic"|"groq"|"openai";
  key:"SEWRELAY_ANTHROPIC_API_KEY"|"SEWRELAY_GROQ_API_KEY"|"SEWRELAY_OPENAI_API_KEY";
  name:string;
  model:string;
  binding:string;
  promptHash:string;
  request:typeof requestOpenAI;
};

const anthropic:LiveProvider = {
  id:"anthropic",key:"SEWRELAY_ANTHROPIC_API_KEY",name:"Anthropic",model:anthropicModel,binding:liveBinding,promptHash:livePromptHash,request:requestAnthropic,
};
const groqProvider:LiveProvider = {
  id:"groq",key:"SEWRELAY_GROQ_API_KEY",name:"Groq",model:groqModel,binding:"groq-live",promptHash:groqPromptHash,request:requestGroq,
};

const openaiProvider:LiveProvider = {
  id:"openai",key:"SEWRELAY_OPENAI_API_KEY",name:"OpenAI",model:openaiModel,binding:"openai-live",promptHash:openaiPromptHash,request:requestOpenAI,
};
const providers = [anthropic,groqProvider,openaiProvider];

export function liveProviderById(id:unknown) {
  return providers.find(provider=>provider.id===id) ?? null;
}

export function liveProviderByBinding(binding:string) {
  return providers.find(provider=>provider.binding===binding) ?? null;
}

export function configuredProvider(ownerId:string,env=process.env) {
  const provider = liveProviderById(env.SEWRELAY_LIVE_AI_PROVIDER ?? "anthropic");
  if (!provider) return null;
  const config = liveConfig(ownerId,env,provider.key);
  return config ? {provider,config} : null;
}
