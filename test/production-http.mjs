import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { setTimeout as pause } from "node:timers/promises";

export function renderedAction(html, data, label) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].find(([form]) => form.includes(label))?.[0];
  assert.ok(form, "rendered form " + label);
  for (const input of form.matchAll(/<input\b[^>]*>/g)) {
    const tag = input[0];
    const name = /\bname="(\$ACTION_[^"]+)"/.exec(tag)?.[1];
    const value = /\bvalue="([^"]*)"/.exec(tag)?.[1] ?? "";
    if (name) data.set(name, value.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&"));
  }
  assert.ok([...data.keys()].some(name => name.startsWith("$ACTION_")));
  return data;
}

export async function withProduction(appUrl, verify, { textilePreview = "unavailable" } = {}) {
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  const origin = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["--import", "./test/textile-preview-http-fixture.mjs", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { env: { ...process.env, SEWRELAY_DATABASE_URL: appUrl, SEWRELAY_TEST_TEXTILE_PREVIEW: textilePreview, NEXT_TELEMETRY_DISABLED: "1", SEWRELAY_LOCAL_HTTP: "1" },
      stdio: ["ignore", "ignore", "pipe"] });
  let originMismatches = 0;
  const lines = createInterface({ input: server.stderr });
  lines.on("line", line => {
    // Retain only a count of the pinned framework diagnostic for our synthetic hosts.
    const message = " header with value `127.0.0.1:" + port +
      "` does not match `origin` header with value `synthetic-cross-origin.example.invalid` from a forwarded Server Actions request. Aborting the action.";
    if (["host","x-forwarded-host"].some(header => line.includes("`" + header + "`" + message))) originMismatches++;
  });
  try {
    let loginHtml;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error("Production server exited; run npm run build before npm run test:db");
      const response = await fetch(origin + "/login").catch(() => null);
      if (response?.ok) {
        loginHtml = await response.text();
        break;
      }
      await pause(100);
    }
    assert.ok(loginHtml, "production login page available");
    await verify({ origin, loginHtml, originMismatchCount: () => originMismatches,
      async assertOriginMismatch(previous) {
        for (let attempt = 0; attempt < 30 && originMismatches === previous; attempt++) await pause(25);
        assert.equal(originMismatches,previous+1,"Next.js logged the specific synthetic Origin/Host mismatch");
      },
    });
  } finally {
    if (server.exitCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
    lines.close();
  }
}

export function submitForm(origin, path, form, requestOrigin = origin, cookie) {
  return fetch(origin + path, { method: "POST", body: form, redirect: "manual",
    headers: { origin: requestOrigin, ...(cookie ? { cookie } : {}) } });
}
