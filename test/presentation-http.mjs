import assert from "node:assert/strict";
import { test } from "node:test";
import { withProduction } from "./production-http.mjs";

test("public presentation renders without an owner session or database", async t => {
  await withProduction(undefined, async ({ origin }) => {
    const pages = [
      ["/", [/Quotes you can compare\. Payments you approve\./, /Pilot stage\. No independent pilot was secured\./, /How it works/, /Frequently asked questions/, /https:\/\/github\.com\/ScapeXYZ\/sewrelay/]],
      ["/evidence", [/Pilot stage\. No independent pilot was secured\./, /No independent transactions exist\./, /synthetic/i]],
      ["/agent", [/ERC-8004 identity not registered yet/, /Financial execution is disabled/]],
    ];
    for (const [path, expected] of pages) {
      await t.test(path, async () => {
        const response = await fetch(origin + path, { redirect: "manual" });
        assert.equal(response.status, 200);
        const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
        for (const pattern of expected) assert.match(html, pattern);
        for (const href of ["/", "/evidence", "/agent", "/orders"]) assert.ok(html.includes('href="' + href + '"'));
        assert.doesNotMatch(html, /0x[a-f0-9]{40}|>Sign out</i);
      });
    }
    await t.test("landing leads with the owner workspace and an illustrative three-step workflow", async () => {
      const response = await fetch(origin + "/");
      const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
      const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1];
      assert.ok(main);
      assert.match(main, /<h1[^>]*>Choose a supplier with confidence\.<\/h1>/);
      assert.match(main, /<a[^>]*href="\/orders"[^>]*>Open owner workspace<\/a>/);
      const workflow = /<ol\b[^>]*>([\s\S]*?)<\/ol>/.exec(main)?.[1];
      assert.ok(workflow);
      assert.equal([...workflow.matchAll(/<li\b/g)].length, 3);
      assert.match(workflow, /Capture requirements[\s\S]*Check cost and policy[\s\S]*Confirm the sourcing plan/);
      assert.match(main, /Illustrative example/);
      assert.match(main, /Financial execution is disabled\./);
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
        assert.doesNotMatch(html, />Saved orders<|>New order<|>No orders yet</);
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
