import assert from "node:assert/strict";
import { test } from "node:test";
import { requestOpenAI } from "../server/extraction/openai.ts";
import { configuredProvider } from "../server/extraction/live-providers.ts";
import { recordedFixture } from "../server/extraction/provider.ts";
import { fixtureContract } from "../server/extraction/contract.ts";
import { verifySuggestion } from "../server/extraction/grounding.ts";

test("OpenAI uses an exact strict, storage-disabled request and returns only completion content", async () => {
  const fixture = recordedFixture("synthetic-nigerian-quote");
  const events = [];
  let sent;
  const ledger = {reserve:async cap=>{events.push(cap);return "reservation";},settle:async(id,cost)=>events.push([id,cost])};
  const result = await requestOpenAI({key:"",dailyCap:8},fixture.source,ledger,async(url,options)=>{
    sent={url,redirect:options.redirect,body:JSON.parse(options.body),reserved:[...events]};
    return Response.json({model:"gpt-5-nano-2025-08-07",usage:{prompt_tokens:500,completion_tokens:300},
      choices:[{finish_reason:"stop",message:{role:"assistant",content:fixture.responses[0],refusal:null}}]});
  });
  const object=properties=>({type:"object",additionalProperties:false,required:Object.keys(properties),properties});
  const claim=object({start:{type:"integer"},end:{type:"integer"},text:{type:"string"},value:{type:"string"}});
  const fields=Object.keys(fixtureContract.outputSchema.variants.quotation.properties.fields.properties);
  const expectedSchema={...object({kind:{type:"string",enum:["quotation"]},
    fields:object(Object.fromEntries(fields.map(field=>[field,{$ref:"#/$defs/claim"}])))}),$defs:{claim}};
  assert.deepEqual(sent,{url:"https://api.openai.com/v1/chat/completions",redirect:"error",reserved:[8],body:{
    model:"gpt-5-nano-2025-08-07",store:false,service_tier:"default",reasoning_effort:"minimal",max_completion_tokens:4096,
    messages:[{role:"system",content:fixtureContract.instructions+"\nIf any required fact is absent or contradictory, use empty claim text and value rather than guessing."},
      {role:"user",content:fixture.source}],
    response_format:{type:"json_schema",json_schema:{name:"quotation",strict:true,schema:expectedSchema}},
  }});
  assert.deepEqual(events,[8,["reservation",145]]);
  assert.equal(result,fixture.responses[0]);
  const grounded=verifySuggestion("quotation",fixture.source,JSON.parse(result),{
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
  const reply=(finish,message)=>Response.json({model:"gpt-5-nano-2025-08-07",usage:{prompt_tokens:500,completion_tokens:300},
    choices:[{finish_reason:finish,message:{role:"assistant",content,...message}}]});
  for (const response of [new Response(null,{status:429}),reply("length",{}),reply("stop",{refusal:"refused"}),
    reply("stop",{tool_calls:[{}]})]) {
    assert.equal(await requestOpenAI(config,"Synthetic quote",ledger,async()=>response),null);
  }
});
