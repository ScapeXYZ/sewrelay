import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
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

export async function withProduction(appUrl, verify) {
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  const origin = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { env: { ...process.env, SEWRELAY_DATABASE_URL: appUrl, NEXT_TELEMETRY_DISABLED: "1", SEWRELAY_LOCAL_HTTP: "1" },
      stdio: ["ignore", "ignore", "ignore"] });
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
    await verify({ origin, loginHtml });
  } finally {
    if (server.exitCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
  }
}

export function submitForm(origin, path, form, requestOrigin = origin, cookie) {
  return fetch(origin + path, { method: "POST", body: form, redirect: "manual",
    headers: { origin: requestOrigin, ...(cookie ? { cookie } : {}) } });
}
