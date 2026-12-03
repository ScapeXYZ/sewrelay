import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createTextilePreviewClient } from "../server/textile-preview.ts";

const expectedRequest = {
  chainId: 42220,
  sellToken: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  buyToken: "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f",
  sellAmount: "2000000",
};

const fixture = {
  status: "preview",
  sellAmount: "2000000",
  buyAmount: "2882270356",
  feeAmount: "399",
  takerPays: "2000000",
  rateRay: "693759000031848504360081",
  availableSellAmount: "8954238",
};

function setup(data = fixture, status = 200) {
  const calls = [];
  const client = createTextilePreviewClient({
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ data }), {
        status,
        headers: { "content-type": "application/json" },
      });
    },
  });
  return { client, calls };
}

test("uses the fixed credential-free Textile preview request", async () => {
  const { client, calls } = setup();
  const result = await client.getPreview();

  assert.equal(result.status, "available");
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    "https://api.textilecredit.com/v2/rfq/preview"
  );
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.redirect, "error");
  assert.deepEqual(
    JSON.parse(calls[0].options.body),
    expectedRequest
  );

  const headers = new Headers(calls[0].options.headers);
  assert.equal(headers.has("authorization"), false);
  assert.equal(headers.has("x-api-key"), false);
});

test("user arguments cannot change the fixed request", async () => {
  const { client, calls } = setup();

  await client.getPreview({
    chainId: 1,
    sellToken: "invalid",
    buyToken: "invalid",
    sellAmount: "999999999",
    url: "https://example.invalid",
  });

  assert.deepEqual(
    JSON.parse(calls[0].options.body),
    expectedRequest
  );
});

test("formats the real preview using exact integer amounts", async () => {
  const { client } = setup();
  const result = await client.getPreview();

  assert.equal(result.status, "available");
  assert.equal(result.sellAmount, "2.000000");
  assert.equal(result.buyAmount, "2882.270356");
  assert.equal(result.feeAmount, "0.000399");
  assert.equal(result.availableSellAmount, "8.954238");
});

const malformed = [
  ["wrong chain", { chainId: 1 }],
  ["wrong chain type", { chainId: "42220" }],
  ["wrong sell token", { sellToken: "invalid" }],
  ["wrong buy token", { buyToken: "invalid" }],
  ["wrong token type", { buyToken: 123 }],
  ["no quote", { status: "no_quote" }],
  ["wrong status", { status: "firm" }],
  ["different sell amount", { sellAmount: "1000000" }],
  ["different taker pays", { takerPays: "3000000" }],
  ["negative amount", { buyAmount: "-1" }],
  ["zero output", { buyAmount: "0" }],
  ["non-numeric amount", { buyAmount: "abc" }],
  ["empty amount", { buyAmount: "" }],
  ["missing amount", { buyAmount: undefined }],
  ["numeric instead of string", { buyAmount: 2882270356 }],
  ["fractional atomic amount", { buyAmount: "1.5" }],
  ["excessive fee", { feeAmount: "2000000" }],
  ["invalid fee", { feeAmount: "-1" }],
  ["invalid rate", { rateRay: "abc" }],
  ["zero rate", { rateRay: "0" }],
  ["inconsistent rate", { rateRay: "1" }],
  ["zero liquidity", { availableSellAmount: "0" }],
  ["insufficient liquidity", { availableSellAmount: "1" }],
  ["outside sanity band", { buyAmount: "9000000000" }],
];

for (const [name, change] of malformed) {
  test(`rejects ${name}`, async () => {
    const { client } = setup({ ...fixture, ...change });
    const result = await client.getPreview();
    assert.equal(result.status, "unavailable");
    assert.equal(result.buyAmount, undefined);
  });
}

test("rejects non-200 responses", async () => {
  const { client } = setup(fixture, 503);
  assert.equal(
    (await client.getPreview()).status,
    "unavailable"
  );
});

test("reuses a cached preview without another upstream call", async () => {
  const { client, calls } = setup();

  const first = await client.getPreview();
  const second = await client.getPreview();

  assert.equal(first.status, "available");
  assert.deepEqual(first, second);
  assert.equal(calls.length, 1);
});

test("rejects oversized response bodies", async () => {
  const client = createTextilePreviewClient({
    fetcher: async () =>
      new Response("x".repeat(16385)),
  });

  assert.equal(
    (await client.getPreview()).status,
    "unavailable"
  );
});

test("rejects redirected responses", async () => {
  const client = createTextilePreviewClient({
    fetcher: async () =>
      Response.redirect("https://example.invalid", 302),
  });

  assert.equal(
    (await client.getPreview()).status,
    "unavailable"
  );
});

test("handles upstream network failure", async () => {
  const client = createTextilePreviewClient({
    fetcher: async () => {
      throw new Error("Synthetic network failure");
    },
  });

  assert.equal(
    (await client.getPreview()).status,
    "unavailable"
  );
});

test("handles upstream timeout", async () => {
  const client = createTextilePreviewClient({
    fetcher: async (_, options) =>
      new Promise((resolve, reject) => {
        options.signal.addEventListener(
          "abort",
          () => reject(options.signal.reason),
          { once: true }
        );
      }),
  });

  assert.equal(
    (await client.getPreview()).status,
    "unavailable"
  );
});

test("concurrent requests share one upstream call", async () => {
  const { client, calls } = setup();

  const results = await Promise.all(
    Array.from({ length: 20 }, () => client.getPreview())
  );

  assert.equal(calls.length, 1);
  assert.ok(
    results.every(result => result.status === "available")
  );
});

test("accepts matching optional identifiers", async () => {
  const { client } = setup({
    ...fixture,
    chainId: 42220,
    sellToken: expectedRequest.sellToken.toLowerCase(),
    buyToken: expectedRequest.buyToken.toLowerCase(),
  });

  assert.equal(
    (await client.getPreview()).status,
    "available"
  );
});

test("rejects invalid JSON", async () => {
  const client = createTextilePreviewClient({
    fetcher: async () => new Response("{invalid-json"),
  });

  assert.equal(
    (await client.getPreview()).status,
    "unavailable"
  );
});


test("refreshes the preview after cache expiry", async () => {
  let time = 100000;
  let calls = 0;

  const client = createTextilePreviewClient({
    now: () => time,
    fetcher: async () => {
      calls++;
      return new Response(JSON.stringify({ data: fixture }));
    },
  });

  await client.getPreview();

  time += 59000;
  await client.getPreview();
  assert.equal(calls, 1);

  time += 1001;
  await client.getPreview();
  assert.equal(calls, 2);
});

test("enforces upstream call cap during clock rollback", async () => {
  let time = 100000;
  let calls = 0;

  const client = createTextilePreviewClient({
    now: () => time,
    fetcher: async () => {
      calls++;
      return new Response(JSON.stringify({ data: fixture }));
    },
  });

  for (let i = 0; i < 3; i++) {
    await client.getPreview();
    time--;
  }

  const result = await client.getPreview();

  assert.equal(calls, 3);
  assert.equal(result.status, "unavailable");
});

test("preview failure never returns invented financial amounts", async () => {
  const { client } = setup({ status: "no_quote" });

  assert.deepEqual(await client.getPreview(), {
    status: "unavailable",
  });
});


test("rejects oversized otherwise-valid JSON", async () => {
  const { client } = setup({
    ...fixture,
    padding: "x".repeat(16385),
  });

  assert.deepEqual(await client.getPreview(), {
    status: "unavailable",
  });
});

test("rejects a consistent rate outside the sanity band", async () => {
  const buyAmount = 9000000000n;
  const rateRay = (2000000n * 10n ** 27n) / buyAmount;

  const { client } = setup({
    ...fixture,
    buyAmount: buyAmount.toString(),
    rateRay: rateRay.toString(),
  });

  assert.deepEqual(await client.getPreview(), {
    status: "unavailable",
  });
});


test("application import graph confines Textile preview to the sourcing presentation", () => {
  const root = process.cwd();
  const files = ["app", "server", "src"].flatMap(folder => readdirSync(join(root, folder), { recursive: true })
    .filter(name => /\.[cm]?[jt]sx?$/.test(name))
    .map(name => resolve(folder, name)));
  const key = file => relative(root, file).split("\\").join("/");
  const config = ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile);
  assert.ifError(config.error);
  const { options, errors } = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  assert.deepEqual(errors, []);
  const graph = new Map();
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const dependencies = new Set();
    function visit(node) {
      let specifier;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
      if (ts.isExternalModuleReference(node)) specifier = node.expression;
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
        specifier = node.arguments[0];
        assert.ok(specifier && ts.isStringLiteralLike(specifier), key(file) + " uses a computed import");
      }
      if (specifier && ts.isStringLiteralLike(specifier)) {
        const resolved = ts.resolveModuleName(specifier.text, file, options, ts.sys).resolvedModule;
        if (specifier.text.startsWith(".") && !specifier.text.endsWith(".css")) assert.ok(resolved, specifier.text + " from " + key(file));
        if (resolved && !resolved.isExternalLibraryImport) dependencies.add(key(resolved.resolvedFileName));
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    graph.set(key(file), dependencies);
  }
  const client = "server/textile-preview.ts";
  const panel = "app/orders/textile-preview.tsx";
  const page = "app/orders/[id]/sourcing/page.tsx";
  const landing = "app/page.tsx";
  assert.deepEqual([...graph.get(client)], []);
  for (const [target, expected] of [[client, [panel]], [panel, [landing, page]], [page, []], [landing, []]]) {
    assert.deepEqual([...graph].filter(([, edges]) => edges.has(target)).map(([file]) => file), expected);
  }
  function reaches(file, seen = new Set()) {
    if (file === client) return true;
    if (seen.has(file)) return false;
    seen.add(file);
    return [...(graph.get(file) ?? [])].some(dep => reaches(dep, seen));
  }
  assert.deepEqual([...graph.keys()].filter(file => reaches(file)).sort(), [page, landing, panel, client].sort());
});
