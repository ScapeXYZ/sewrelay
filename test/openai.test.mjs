import assert from "node:assert/strict";
import { test } from "node:test";
import { requestOpenAI } from "../server/extraction/openai.ts";
import { configuredProvider } from "../server/extraction/live-providers.ts";
import { recordedFixture } from "../server/extraction/provider.ts";
import { fixtureContract, liveQuotationTextInstructions, parseLiveQuotationText } from "../server/extraction/contract.ts";
import { verifyLiveQuotationText } from "../server/extraction/grounding.ts";

test("OpenAI 401 diagnostics expose only allowlisted codes and validated request IDs and leave the hold pending", async () => {
  const id = "req_0123456789abcdef0123456789abcdef";
  for (const [code, requestId, expected] of [
    ["invalid_api_key", id, { category:"invalid_api_key", requestId:id }],
    ["ip_not_authorized", "req_private-secret", { category:"ip_not_authorized" }],
    ["synthetic-secret", "req_private-secret", { category:"authentication_rejected_unspecified" }],
  ]) {
    const events = [];
    const ledger = {reserve:async()=>{events.push("reserved");return "hold";},settle:async()=>assert.fail("401 settled")};
    const output = await requestOpenAI({key:"offline",dailyCap:1},"Synthetic quote",ledger,
      async()=>Response.json({error:{code,message:"synthetic-secret"}}, {status:401,headers:{"x-request-id":requestId}}),
      ()=>events.push("dispatch"), status=>events.push(status), ()=>assert.fail("401 recorded usage"),
      diagnostic=>events.push(diagnostic));
    assert.equal(output,null);
    assert.deepEqual(events,["reserved","dispatch",401,expected]);
  }
});

test("OpenAI uses an exact strict, storage-disabled request and returns only completion content", async () => {
  const fixture = recordedFixture("synthetic-nigerian-quote");
  const events = [];
  const original=JSON.parse(fixture.responses[0]);
  const content=JSON.stringify({...original,fields:Object.fromEntries(Object.entries(original.fields).map(([field,claim])=>[field,claim.text]))});
  let sent;
  let usage;
  const ledger = {reserve:async cap=>{events.push(cap);return "reservation";},settle:async(id,cost)=>events.push([id,cost])};
  const result = await requestOpenAI({key:"",dailyCap:8},fixture.source,ledger,async(url,options)=>{
    sent={url,redirect:options.redirect,body:JSON.parse(options.body),reserved:[...events]};
    return Response.json({model:"gpt-6-luna",usage:{prompt_tokens:500,completion_tokens:300},
      choices:[{finish_reason:"stop",message:{role:"assistant",content,refusal:null}}]});
  },undefined,undefined,value=>{usage=value;});
  const object=properties=>({type:"object",additionalProperties:false,required:Object.keys(properties),properties});
  const fields=Object.keys(fixtureContract.outputSchema.variants.quotation.properties.fields.properties);
  const expectedSchema=object({kind:{type:"string",enum:["quotation"]},
    fields:object(Object.fromEntries(fields.map(field=>[field,{type:"string"}])))});
  assert.deepEqual(sent,{url:"https://api.openai.com/v1/chat/completions",redirect:"error",reserved:[8],body:{
    model:"gpt-6-luna",store:false,service_tier:"default",reasoning_effort:"none",max_completion_tokens:4096,
    messages:[{role:"developer",content:liveQuotationTextInstructions},
      {role:"user",content:fixture.source}],
    response_format:{type:"json_schema",json_schema:{name:"quotation_text_v1",strict:true,schema:expectedSchema}},
  }});
  assert.deepEqual(events,[8,["reservation",220]]);
  assert.deepEqual(usage,{promptTokens:500,completionTokens:300,cacheWriteTokens:0,ledgerMicrousd:220});
  assert.equal(result,content);
  const grounded=verifyLiveQuotationText(fixture.source,parseLiveQuotationText(JSON.parse(result)),{
    orderId:"73e71b31-535f-4350-b997-36ff8326d355",orderRevision:1,quoteId:"48cee481-87f6-4aff-b23d-61a071a3a74e",
    recipientReference:"synthetic",sourceReference:"synthetic/quote",
  });
  assert.equal(grounded.values.materialsCost,"1000000");
});

test("OpenAI is opt-in, owner-scoped and never falls back to another credential", () => {
  const owner="ccc194a1-86da-4c77-b761-675ff2d1ef22";
  const env={SEWRELAY_LIVE_AI_PROVIDER:"openai",SEWRELAY_LIVE_AI_OWNER:owner,SEWRELAY_LIVE_AI_DAILY_CAP:"8",
    SEWRELAY_ANTHROPIC_API_KEY:"offline-placeholder"};
  assert.equal(configuredProvider(owner,env),null);
  assert.equal(configuredProvider(owner,{...env,SEWRELAY_LIVE_AI:"1"}),null);
  const active={...env,SEWRELAY_LIVE_AI:"1",SEWRELAY_OPENAI_API_KEY:"offline-placeholder"};
  assert.equal(configuredProvider(owner,active)?.provider.id,"openai");
  assert.equal(configuredProvider("32ecd670-dc49-46e3-a4e6-b15934e98bdf",active),null);
});

test("OpenAI refuses rate limits, refusals, tool calls and truncated completions", async () => {
  const config={key:"",dailyCap:3};
  const ledger={reserve:async()=>"reservation",settle:async()=>{}};
  const content=recordedFixture("synthetic-nigerian-quote").responses[0];
  const reply=(finish,message)=>Response.json({model:"gpt-6-luna",usage:{prompt_tokens:500,completion_tokens:300},
    choices:[{finish_reason:finish,message:{role:"assistant",content,...message}}]});
  for (const response of [new Response(null,{status:429}),reply("length",{}),reply("stop",{refusal:"refused"}),
    reply("stop",{tool_calls:[{}]})]) {
    assert.equal(await requestOpenAI(config,"Synthetic quote",ledger,async()=>response),null);
  }
});

test("Luna settlement accounts for cache writes and the long-context threshold", async () => {
  const content=recordedFixture("synthetic-nigerian-quote").responses[0];
  for (const [input,writes,expected] of [[272000,1000,32201],[272001,1000,63275]]) {
    const settled=[];
    const ledger={reserve:async()=>"reservation",settle:async(_,cost)=>settled.push(cost)};
    const output=await requestOpenAI({key:"",dailyCap:1},"Synthetic quote",ledger,async()=>Response.json({
      model:"gpt-6-luna",usage:{prompt_tokens:input,completion_tokens:4096,prompt_tokens_details:{cache_write_tokens:writes}},
      choices:[{finish_reason:"stop",message:{role:"assistant",content}}],
    }));
    assert.equal(output,content);
    assert.deepEqual(settled,[expected]);
  }
});
