import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const guard = fileURLToPath(new URL("../scripts/presentation-guard.mjs", import.meta.url));

test("presentation build guard rejects prohibited public copy and leaves historical evidence and security tests alone", t => {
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
  const run = () => spawnSync(process.execPath, [guard], { cwd: root, encoding: "utf8" });
  const clean = run();
  assert.equal(clean.status, 0, clean.stderr);
  fixture("app/evidence/page.tsx", "<p>GUARANTEED   savings</p>");
  const blocked = run();
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stderr, /app\/evidence\/page\.tsx.*guaranteed savings/i);
});
