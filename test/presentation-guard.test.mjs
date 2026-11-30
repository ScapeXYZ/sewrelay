import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const guard = fileURLToPath(new URL("../scripts/presentation-guard.mjs", import.meta.url));

function publicCopyFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "sewrelay-copy-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function fixture(path, text) {
    const target = join(root, path);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, text);
  }
  for (const path of ["app/page.tsx", "app/evidence/page.tsx", "app/agent/page.tsx",
    "app/presentation/shell.tsx", "app/brand.ts", "README.md", "docs/SUBMISSION.md"]) {
    fixture(path, "Pilot stage. No independent pilot was secured.");
  }
  fixture("docs/evidence/historical.md", "Guaranteed savings");
  fixture("test/security.test.mjs", "Guaranteed savings");
  return { fixture, run: () => spawnSync(process.execPath, [guard], { cwd: root, encoding: "utf8" }) };
}

test("presentation build guard rejects prohibited public copy and leaves historical evidence and security tests alone", t => {
  const { fixture, run } = publicCopyFixture(t);
  const clean = run();
  assert.equal(clean.status, 0, clean.stderr);
  fixture("app/evidence/page.tsx", "<p>GUARANTEED   savings</p>");
  const blocked = run();
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stderr, /app\/evidence\/page\.tsx.*savings/i);
});

for (const term of ["autonomous", "live payments", "savings", "customers"]) {
  test(`presentation build guard rejects exact term "${term}" regardless of case`, t => {
    const { fixture, run } = publicCopyFixture(t);
    for (const variant of [term, term.toUpperCase(), term[0].toUpperCase() + term.slice(1)]) {
      fixture("app/page.tsx", `<p>${variant}</p>`);
      const result = run();
      assert.equal(result.status, 1, `expected rejection of "${variant}"`);
      assert.ok(result.stderr.includes(`"${term}"`), result.stderr);
    }
  });
}

test("presentation build guard permits words outside the exact list", t => {
  const { fixture, run } = publicCopyFixture(t);
  fixture("app/page.tsx", "customer · autonomy · payment features · production ready");
  assert.equal(run().status, 0);
});
