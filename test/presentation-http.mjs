import assert from "node:assert/strict";
import { test } from "node:test";
import { withProduction } from "./production-http.mjs";

test("public presentation renders without an owner session or database", async t => {
  await withProduction(undefined, async ({ origin }) => {
    const pages = [
      ["/", [/From global orders to local payments\./, /Pilot stage\. No independent pilot was secured\./, /Your next order, made easier\./, /https:\/\/github\.com\/ScapeXYZ\/sewrelay/]],
      ["/evidence", [/Pilot stage\. No independent pilot was secured\./, /No independent transactions exist\./, /synthetic/i]],
      ["/agent", [/ERC-8004 identity #10209/, /Financial execution is disabled/]],
    ];
    for (const [path, expected] of pages) {
      await t.test(path, async () => {
        const response = await fetch(origin + path, { redirect: "manual" });
        assert.equal(response.status, 200);
        const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
        for (const pattern of expected) assert.match(html, pattern);
        for (const href of ["/", "/evidence", "/agent", "/login"]) assert.ok(html.includes('href="' + href + '"'));
        assert.doesNotMatch(html, />Sign out</i);
      });
    }
    await t.test("landing opens the real sign-in and shows the four-stage journey", async () => {
      const html = (await (await fetch(origin + "/")).text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
      assert.match(html, /<h1[^>]*>From global orders to local payments\.<\/h1>/);
      assert.match(html, /<a[^>]*href="\/login"[^>]*>Get started[\s\S]*?<\/a>/);
      assert.match(html, /<h3>Create an order<\/h3>[\s\S]*<h3>Find your supplier<\/h3>[\s\S]*<h3>Confirm your choice<\/h3>[\s\S]*<h3>Pay your supplier<\/h3>/);
      assert.match(html, /Not live yet/);
      assert.match(html, /From dollars to naira/);
      assert.match(html, /No firm quote, no swap, no payment\./);
      assert.match(html, /Made for the people who make things\./);
      assert.match(html, /Rate unavailable right now\./);
      assert.match(html, /<canvas[^>]+role="img"/);
      for (const [path, heading] of [["/login", /Welcome back/], ["/judge/login", /Judge sign in/]]) {
        const signIn = await (await fetch(origin + path)).text();
        assert.match(signIn, heading);
        assert.match(signIn, /aria-label="Show password"/);
        assert.match(signIn, /Back to home/);
      }
    });
    await t.test("public evidence and agent disclose the indicative-only Textile scope", async () => {
      for (const page of ["/agent", "/evidence"]) {
        const html = await (await fetch(origin + page)).text();
        assert.match(html, /Reads Textile(?:&#x27;|')s public indicative preview on Celo mainnet\. No firm quote, no swap, no payment\./);
      }
    });
    await t.test("empty execution evidence and the Pay stage make no transaction success claim", async () => {
      const evidence = (await (await fetch(origin + "/evidence")).text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
      const panel = /<section[^>]*id="textile-evidence"[^>]*>[\s\S]*?<\/section>/.exec(evidence)?.[0];
      assert.ok(panel);
      assert.match(panel, /No Textile conversion or payment has been executed through this flow\./);
      assert.match(panel, /Test activity by the project team\. No independent user\. Not a Textile-track qualification\. Loops crediting of the tag is unconfirmed\./);
      assert.doesNotMatch(panel, /Transaction succeeded|Verified Textile conversion|0x[0-9a-f]{64}/i);
      assert.match(evidence, /View the registration transaction/);
      const landing = await (await fetch(origin + "/")).text();
      assert.match(landing, /<h3>Pay your supplier<\/h3>[\s\S]*?<small>Not live yet<\/small>/);
    });
    await t.test("orders still requires an owner session", async () => {
      const response = await fetch(origin + "/orders", { redirect: "manual" });
      if (response.status === 307) {
        assert.equal(response.headers.get("location"), "/login");
      } else {
        // The existing loading boundary can flush before the server redirect.
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.match(html, /NEXT_REDIRECT;replace;\/login;307/);
        assert.doesNotMatch(html, />Continue working<|>Start a new order<|>No orders yet</);
      }
    });
    await t.test("brand favicon is served as an image", async () => {
      const response = await fetch(origin + "/favicon.ico");
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /^image\//);
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    });
  });
});

test("landing shows one USD₮ and a retrieval time on a validated fixture rate", async () => {
  await withProduction(undefined, async ({ origin }) => {
    const html = (await (await fetch(origin + "/")).text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    const visible = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, "");
    assert.match(visible, /1 USD₮\s*≈\s*1,400\.00 cNGN/);
    assert.match(html, /Last successful retrieval <time dateTime="[^"]+">/);
    assert.match(html, /No firm quote, no swap, no payment\./);
  }, { textilePreview: "available" });
});
