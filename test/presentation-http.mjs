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
