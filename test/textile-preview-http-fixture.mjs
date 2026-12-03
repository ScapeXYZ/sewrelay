const endpoint = "https://api.textilecredit.com/v2/rfq/preview";
const original = globalThis.fetch;
const mode = process.env.SEWRELAY_TEST_TEXTILE_PREVIEW;
globalThis.fetch = async (input, options) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url !== endpoint) return original(input, options);
  if (!["available", "changed"].includes(mode)) throw new Error("Synthetic preview network failure");
  const buy = mode === "available" ? 2800000000n : 3000000000n;
  return Response.json({ data: {
    status: "preview", sellAmount: "2000000", buyAmount: String(buy), feeAmount: "399", takerPays: "2000000",
    rateRay: String(2000000n * 10n ** 27n / buy), availableSellAmount: "8954238",
  } });
};
