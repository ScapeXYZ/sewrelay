import type { fixtureContract } from "./contract.ts";

export type FixtureRequest = Readonly<{
  preparedText:string;
  systemInstructions:string;
  outputSchema:typeof fixtureContract.outputSchema;
}>;

// Recorded responses are selected locally. The fixture provider receives only the fixed request.
export function bindFixtureProvider(responses:readonly string[]) {
  return (_request:FixtureRequest) => responses.slice(0,2);
}
