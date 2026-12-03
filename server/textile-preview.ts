const config = Object.freeze({
  url: "https://api.textilecredit.com/v2/rfq/preview",
  chainId: 42220,
  sellToken: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  buyToken: "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f",
  sellAmount: "2000000",
  minimum: 1000000n,
  maximum: 10000000n,
  timeoutMs: 5000,
  maxBytes: 16384,
  cacheMs: 60000,
  windowMs: 60000,
  maxCalls: 3,
  referenceRate: 1440n,
  sanityPercent: 25n,
  toleranceBps: 100n,
});

const RAY = 10n ** 27n;
const BPS = 10000n;

type Preview =
  | {
      status: "available";
      sellAmount: string;
      buyAmount: string;
      feeAmount: string;
      availableSellAmount: string;
      checkedAt: string;
    }
  | { status: "unavailable" };

type Options = {
  fetcher?: typeof fetch;
  now?: () => number;
};

function unavailable(): Preview {
  return { status: "unavailable" };
}

function record(value: unknown): Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new Error("Invalid object");
  }
  return value as Record<string, unknown>;
}

function atomic(value: unknown): bigint {
  if (
    typeof value !== "string" ||
    !/^[0-9]{1,78}$/.test(value)
  ) {
    throw new Error("Invalid atomic amount");
  }

  const result = BigInt(value);

  if (result >= 2n ** 256n) {
    throw new Error("Amount exceeds uint256");
  }

  return result;
}

function format(value: bigint): string {
  return (
    (value / 1000000n).toString() +
    "." +
    (value % 1000000n).toString().padStart(6, "0")
  );
}

function addressMatches(
  value: unknown,
  expected: string
): boolean {
  return (
    typeof value === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(value) &&
    value.toLowerCase() === expected.toLowerCase()
  );
}

function validate(
  payload: unknown,
  checkedAt: string
): Preview {
  const data = record(record(payload).data);

  if (data.status !== "preview") {
    return unavailable();
  }

  if (
    ("chainId" in data &&
      data.chainId !== config.chainId) ||
    ("sellToken" in data &&
      !addressMatches(data.sellToken, config.sellToken)) ||
    ("buyToken" in data &&
      !addressMatches(data.buyToken, config.buyToken))
  ) {
    return unavailable();
  }

  const sell = atomic(data.sellAmount);
  const buy = atomic(data.buyAmount);
  const fee = atomic(data.feeAmount);
  const rate = atomic(data.rateRay);
  const liquidity = atomic(data.availableSellAmount);

  if (
    sell !== BigInt(config.sellAmount) ||
    buy === 0n ||
    rate === 0n ||
    fee >= sell ||
    liquidity < sell ||
    ("takerPays" in data &&
      atomic(data.takerPays) !== sell)
  ) {
    return unavailable();
  }

  // Fixed reference sanity band, not a market claim.
  const scaledBuy = buy * 100n;

  if (
    scaledBuy <
      sell * config.referenceRate *
      (100n - config.sanityPercent) ||
    scaledBuy >
      sell * config.referenceRate *
      (100n + config.sanityPercent)
  ) {
    return unavailable();
  }

  // RAY scale is documented by Textile.
  // Inverse orientation is inferred from captured
  // USDt-to-cNGN fixtures, not guaranteed by the API.
  // Permit 1% relative deviation from the gross
  // implied rate, including fee effects.
  const expected = sell * RAY;
  const observed = buy * rate;
  const difference =
    expected > observed
      ? expected - observed
      : observed - expected;

  if (
    difference * BPS >
    expected * config.toleranceBps
  ) {
    return unavailable();
  }

  return {
    status: "available",
    sellAmount: format(sell),
    buyAmount: format(buy),
    feeAmount: format(fee),
    availableSellAmount: format(liquidity),
    checkedAt,
  };
}

async function readBounded(
  response: Response
): Promise<unknown> {
  const length = response.headers.get("content-length");

  if (
    length !== null &&
    (!/^[0-9]+$/.test(length) ||
      BigInt(length) > BigInt(config.maxBytes))
  ) {
    throw new Error("Invalid response size");
  }

  if (!response.body) {
    throw new Error("Missing response body");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });

  let total = 0;
  let body = "";

  try {
    while (true) {
      const chunk = await reader.read();

      if (chunk.done) break;

      total += chunk.value.byteLength;

      if (total > config.maxBytes) {
        void reader.cancel().catch(() => {});
        throw new Error("Response too large");
      }

      body += decoder.decode(chunk.value, {
        stream: true,
      });
    }

    body += decoder.decode();
    return JSON.parse(body);
  } finally {
    reader.releaseLock();
  }
}

export function createTextilePreviewClient(
  options: Options = {}
) {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;

  let cached: Preview | undefined;
  let cachedAt = 0;
  let inFlight: Promise<Preview> | undefined;
  let attempts: number[] = [];

  async function request(): Promise<Preview> {
    const sell = atomic(config.sellAmount);

    if (
      sell < config.minimum ||
      sell > config.maximum
    ) {
      return unavailable();
    }

    const controller = new AbortController();

    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Preview timeout"));
        }, config.timeoutMs);
      });

      const operation = async (): Promise<Preview> => {
        const response = await fetcher(config.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          redirect: "error",
          credentials: "omit",
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            chainId: config.chainId,
            sellToken: config.sellToken,
            buyToken: config.buyToken,
            sellAmount: config.sellAmount,
          }),
        });

        if (
          response.status !== 200 ||
          response.redirected
        ) {
          return unavailable();
        }

        const payload = await readBounded(response);

        return validate(
          payload,
          new Date(now()).toISOString()
        );
      };

      return await Promise.race([
        operation(),
        timeout,
      ]);
    } catch {
      return unavailable();
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      controller.abort();
    }
  }

  async function getPreview(): Promise<Preview> {
    const time = now();

    if (
      cached !== undefined &&
      time >= cachedAt &&
      time - cachedAt < config.cacheMs
    ) {
      return cached;
    }

    if (inFlight) return inFlight;

    attempts = attempts.filter(
      attempt => time - attempt < config.windowMs
    );

    if (attempts.length >= config.maxCalls) {
      return unavailable();
    }

    attempts.push(time);

    inFlight = request()
      .then(result => {
        cached = result;
        cachedAt = now();
        return result;
      })
      .finally(() => {
        inFlight = undefined;
      });

    return inFlight;
  }

  return { getPreview };
}

// Production callers share one process-local client.
const sharedClient = createTextilePreviewClient();

export function getTextilePreview(): Promise<Preview> {
  return sharedClient.getPreview();
}
